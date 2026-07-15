const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("EndorsementPool", function () {
  let endorsementPool;
  let resourceEconomy;
  let owner, endorser, target, verifier, user1, user2, unauthorized;

  const EndorsementType = {
    COLLEAGUE: 0,
    CLIENT: 1,
    PEER: 2,
    USER: 3,
  };

  const EndorsementStatus = {
    PENDING: 0,
    VERIFIED: 1,
    REJECTED: 2,
    SLASHED: 3,
  };

  const ResourceType = {
    GPU_HOUR: 0,
    API_CREDIT: 1,
    TOOL_SUBSCRIPTION: 2,
    GPU_STORAGE: 3,
  };

  const MINIMUM_STAKE = ethers.parseEther("1");
  const VALID_SIGNALS = [10, 20, 30, 40, 50, 60];
  const VERIFICATION_WINDOW = 7 * 24 * 60 * 60; // 7 days
  const CONFLICT_LOCK_PERIOD = 30 * 24 * 60 * 60; // 30 days

  beforeEach(async function () {
    [owner, endorser, target, verifier, user1, user2, unauthorized] = await ethers.getSigners();

    // Deploy ResourceEconomy
    const ResourceEconomy = await ethers.getContractFactory("ResourceEconomy");
    resourceEconomy = await ResourceEconomy.deploy(owner.address);
    await resourceEconomy.waitForDeployment();

    // Deploy EndorsementPool
    const EndorsementPool = await ethers.getContractFactory("EndorsementPool");
    endorsementPool = await EndorsementPool.deploy();
    await endorsementPool.waitForDeployment();

    // Set EndorsementPool as authorized in ResourceEconomy
    await resourceEconomy.setAuthorizedContract(await endorsementPool.getAddress(), true);

    // Mint resources to endorser for staking
    await resourceEconomy.mint(endorser.address, ResourceType.GPU_HOUR, ethers.parseEther("100"), "initial mint");
  });

  /*//////////////////////////////////////////////////////////////
                        1. Endorsement (submitEndorsement)
  //////////////////////////////////////////////////////////////*/

  describe("submitEndorsement", function () {
    it("should allow endorser to submit a valid endorsement", async function () {
      const tx = await endorsementPool
        .connect(endorser)
        .submitEndorsement(target.address, EndorsementType.COLLEAGUE, MINIMUM_STAKE, VALID_SIGNALS);

      await expect(tx)
        .to.emit(endorsementPool, "EndorsementSubmitted")
        .withArgs(1, endorser.address, target.address, EndorsementType.COLLEAGUE, MINIMUM_STAKE);

      const endorsement = await endorsementPool.getEndorsement(1);
      expect(endorsement.endorser).to.equal(endorser.address);
      expect(endorsement.target).to.equal(target.address);
      expect(endorsement.endorsementType).to.equal(EndorsementType.COLLEAGUE);
      expect(endorsement.stake).to.equal(MINIMUM_STAKE);
      expect(endorsement.signals).to.deep.equal(VALID_SIGNALS);
      expect(endorsement.status).to.equal(EndorsementStatus.PENDING);
      expect(endorsement.timestamp).to.be.gt(0);
    });

    it("should reject self-endorsement", async function () {
      await expect(
        endorsementPool
          .connect(endorser)
          .submitEndorsement(endorser.address, EndorsementType.COLLEAGUE, MINIMUM_STAKE, VALID_SIGNALS)
      ).to.be.revertedWithCustomError(endorsementPool, "SelfEndorsementNotAllowed");
    });

    it("should reject stake below minimum", async function () {
      const lowStake = ethers.parseEther("0.5");
      await expect(
        endorsementPool
          .connect(endorser)
          .submitEndorsement(target.address, EndorsementType.COLLEAGUE, lowStake, VALID_SIGNALS)
      ).to.be.revertedWithCustomError(endorsementPool, "InvalidStakeAmount").withArgs(lowStake, MINIMUM_STAKE);
    });

    it("should reject signal value above 100", async function () {
      const invalidSignals = [10, 20, 101, 40, 50, 60];
      await expect(
        endorsementPool
          .connect(endorser)
          .submitEndorsement(target.address, EndorsementType.COLLEAGUE, MINIMUM_STAKE, invalidSignals)
      ).to.be.revertedWithCustomError(endorsementPool, "SignalOutOfRange").withArgs(2, 101);
    });

    it("should reject endorsement when conflict of interest exists", async function () {
      // Register conflict via owner
      await endorsementPool.registerConflict(endorser.address, target.address, CONFLICT_LOCK_PERIOD);

      await expect(
        endorsementPool
          .connect(endorser)
          .submitEndorsement(target.address, EndorsementType.COLLEAGUE, MINIMUM_STAKE, VALID_SIGNALS)
      ).to.be.revertedWithCustomError(endorsementPool, "ConflictOfInterestDetected")
        .withArgs(endorser.address, target.address);
    });

    it("should increment endorsement IDs correctly", async function () {
      await endorsementPool
        .connect(endorser)
        .submitEndorsement(target.address, EndorsementType.COLLEAGUE, MINIMUM_STAKE, VALID_SIGNALS);

      await endorsementPool
        .connect(user1)
        .submitEndorsement(target.address, EndorsementType.PEER, MINIMUM_STAKE, VALID_SIGNALS);

      expect(await endorsementPool.totalEndorsements()).to.equal(2);
    });
  });

  /*//////////////////////////////////////////////////////////////
                        2. Slash (slashEndorsement)
  //////////////////////////////////////////////////////////////*/

  describe("slashEndorsement", function () {
    beforeEach(async function () {
      await endorsementPool
        .connect(endorser)
        .submitEndorsement(target.address, EndorsementType.COLLEAGUE, MINIMUM_STAKE, VALID_SIGNALS);

      // Add verifier
      await endorsementPool.addVerifier(verifier.address);
    });

    it("should allow verifier to slash a pending endorsement", async function () {
      const tx = await endorsementPool.connect(verifier).slashEndorsement(1, "Fraudulent endorsement");

      await expect(tx)
        .to.emit(endorsementPool, "EndorsementSlashed")
        .withArgs(1, endorser.address, MINIMUM_STAKE, "Fraudulent endorsement");

      const endorsement = await endorsementPool.getEndorsement(1);
      expect(endorsement.status).to.equal(EndorsementStatus.SLASHED);
      expect(await endorsementPool.totalSlashed(endorser.address)).to.equal(MINIMUM_STAKE);
    });

    it("should allow verifier to slash a verified endorsement", async function () {
      await endorsementPool.connect(verifier).verifyEndorsement(1, true);
      expect((await endorsementPool.getEndorsement(1)).status).to.equal(EndorsementStatus.VERIFIED);

      await endorsementPool.connect(verifier).slashEndorsement(1, "Post-verification fraud");
      const endorsement = await endorsementPool.getEndorsement(1);
      expect(endorsement.status).to.equal(EndorsementStatus.SLASHED);
    });

    it("should accumulate totalSlashed for multiple slashes", async function () {
      await endorsementPool
        .connect(endorser)
        .submitEndorsement(user1.address, EndorsementType.CLIENT, MINIMUM_STAKE, VALID_SIGNALS);

      await endorsementPool.connect(verifier).slashEndorsement(1, "first slash");
      await endorsementPool.connect(verifier).slashEndorsement(2, "second slash");

      expect(await endorsementPool.totalSlashed(endorser.address)).to.equal(MINIMUM_STAKE * 2n);
    });

    it("should reject slash of non-existent endorsement", async function () {
      await expect(
        endorsementPool.connect(verifier).slashEndorsement(999, "nonexistent")
      ).to.be.revertedWithCustomError(endorsementPool, "EndorsementNotFound").withArgs(999);
    });

    it("should reject slash of already rejected endorsement", async function () {
      await endorsementPool.connect(verifier).verifyEndorsement(1, false);
      await expect(
        endorsementPool.connect(verifier).slashEndorsement(1, "already rejected")
      ).to.be.revertedWithCustomError(endorsementPool, "InvalidEndorsementStatus").withArgs(1, EndorsementStatus.REJECTED);
    });

    it("should reject slash by non-verifier", async function () {
      await expect(
        endorsementPool.connect(unauthorized).slashEndorsement(1, "unauthorized")
      ).to.be.revertedWithCustomError(endorsementPool, "Unauthorized").withArgs(unauthorized.address);
    });
  });

  /*//////////////////////////////////////////////////////////////
                        3. Credential Query
  //////////////////////////////////////////////////////////////*/

  describe("Credential Queries", function () {
    beforeEach(async function () {
      await endorsementPool
        .connect(endorser)
        .submitEndorsement(target.address, EndorsementType.COLLEAGUE, MINIMUM_STAKE, VALID_SIGNALS);

      await endorsementPool.addVerifier(verifier.address);
      await endorsementPool.connect(verifier).verifyEndorsement(1, true);
    });

    it("should return correct credential ID for endorsement", async function () {
      const credentialId = await endorsementPool.getEndorsementCredential(1);
      expect(credentialId).to.equal(1);
    });

    it("should return 0 for unverified endorsement (no credential)", async function () {
      await endorsementPool
        .connect(endorser)
        .submitEndorsement(target.address, EndorsementType.PEER, MINIMUM_STAKE, VALID_SIGNALS);

      expect(await endorsementPool.getEndorsementCredential(2)).to.equal(0);
    });

    it("should return correct credential holder", async function () {
      expect(await endorsementPool.holderOf(1)).to.equal(target.address);
    });

    it("should return correct credential balance for holder", async function () {
      expect(await endorsementPool.credentialBalanceOf(target.address)).to.equal(1);

      // Add another verified endorsement for target
      await endorsementPool
        .connect(user1)
        .submitEndorsement(target.address, EndorsementType.USER, MINIMUM_STAKE, VALID_SIGNALS);
      await endorsementPool.connect(verifier).verifyEndorsement(2, true);

      expect(await endorsementPool.credentialBalanceOf(target.address)).to.equal(2);
    });

    it("should return all credential IDs for a holder", async function () {
      await endorsementPool
        .connect(user1)
        .submitEndorsement(target.address, EndorsementType.PEER, MINIMUM_STAKE, VALID_SIGNALS);
      await endorsementPool.connect(verifier).verifyEndorsement(2, true);

      const credentials = await endorsementPool.getCredentialsOf(target.address);
      expect(credentials.length).to.equal(2);
      expect(credentials[0]).to.equal(1);
      expect(credentials[1]).to.equal(2);
    });

    it("should return correct endorsement ID from credential", async function () {
      expect(await endorsementPool.getCredentialEndorsement(1)).to.equal(1);
    });

    it("should allow owner to set credential URI", async function () {
      await endorsementPool.setCredentialURI(1, "https://example.com/credential/1");
      expect(await endorsementPool.credentialURI(1)).to.equal("https://example.com/credential/1");
    });

    it("should reject setting URI for non-existent credential", async function () {
      await expect(
        endorsementPool.setCredentialURI(999, "https://example.com/credential/999")
      ).to.be.revertedWithCustomError(endorsementPool, "EndorsementNotFound").withArgs(999);
    });

    it("should report credential as valid when endorsement is verified", async function () {
      expect(await endorsementPool.isCredentialValid(1)).to.be.true;
    });

    it("should report credential as invalid when endorsement is slashed", async function () {
      await endorsementPool.connect(verifier).slashEndorsement(1, "fraud");
      expect(await endorsementPool.isCredentialValid(1)).to.be.false;
    });
  });

  /*//////////////////////////////////////////////////////////////
                        4. Verifier Management
  //////////////////////////////////////////////////////////////*/

  describe("Verifier Management (onlyOwner)", function () {
    it("should allow owner to add a verifier", async function () {
      await endorsementPool.addVerifier(verifier.address);
      expect(await endorsementPool.verifiers(verifier.address)).to.be.true;
    });

    it("should allow owner to remove a verifier", async function () {
      await endorsementPool.addVerifier(verifier.address);
      await endorsementPool.removeVerifier(verifier.address);
      expect(await endorsementPool.verifiers(verifier.address)).to.be.false;
    });

    it("should reject addVerifier by non-owner", async function () {
      await expect(
        endorsementPool.connect(unauthorized).addVerifier(verifier.address)
      ).to.be.revertedWithCustomError(endorsementPool, "Unauthorized").withArgs(unauthorized.address);
    });

    it("should reject removeVerifier by non-owner", async function () {
      await endorsementPool.addVerifier(verifier.address);
      await expect(
        endorsementPool.connect(unauthorized).removeVerifier(verifier.address)
      ).to.be.revertedWithCustomError(endorsementPool, "Unauthorized").withArgs(unauthorized.address);
    });
  });

  /*//////////////////////////////////////////////////////////////
                        5. Conflict of Interest
  //////////////////////////////////////////////////////////////*/

  describe("hasConflictOfInterest", function () {
    it("should return false when no conflict registered and no recent endorsements", async function () {
      expect(await endorsementPool.hasConflictOfInterest(endorser.address, target.address)).to.be.false;
    });

    it("should return true when explicit conflict is registered", async function () {
      await endorsementPool.registerConflict(endorser.address, target.address, CONFLICT_LOCK_PERIOD);
      expect(await endorsementPool.hasConflictOfInterest(endorser.address, target.address)).to.be.true;
      expect(await endorsementPool.hasConflictOfInterest(target.address, endorser.address)).to.be.true; // symmetric
    });

    it("should return false after conflict expires", async function () {
      await endorsementPool.registerConflict(endorser.address, target.address, 3600); // 1 hour
      await time.increase(3601);
      expect(await endorsementPool.hasConflictOfInterest(endorser.address, target.address)).to.be.false;
    });

    it("should return true when endorser has 3+ recent endorsements for same target", async function () {
      // Submit 3 endorsements within CONFLICT_LOCK_PERIOD
      for (let i = 0; i < 3; i++) {
        await endorsementPool
          .connect(endorser)
          .submitEndorsement(target.address, EndorsementType.COLLEAGUE, MINIMUM_STAKE, VALID_SIGNALS);
      }

      expect(await endorsementPool.hasConflictOfInterest(endorser.address, target.address)).to.be.true;
    });

    it("should return false when only 2 recent endorsements for same target", async function () {
      for (let i = 0; i < 2; i++) {
        await endorsementPool
          .connect(endorser)
          .submitEndorsement(target.address, EndorsementType.COLLEAGUE, MINIMUM_STAKE, VALID_SIGNALS);
      }

      expect(await endorsementPool.hasConflictOfInterest(endorser.address, target.address)).to.be.false;
    });

    it("should allow owner to clear conflict", async function () {
      await endorsementPool.registerConflict(endorser.address, target.address, CONFLICT_LOCK_PERIOD);
      expect(await endorsementPool.hasConflictOfInterest(endorser.address, target.address)).to.be.true;

      await endorsementPool.clearConflict(endorser.address, target.address);
      expect(await endorsementPool.hasConflictOfInterest(endorser.address, target.address)).to.be.false;
    });

    it("should reject registerConflict by non-owner", async function () {
      await expect(
        endorsementPool.connect(unauthorized).registerConflict(endorser.address, target.address, CONFLICT_LOCK_PERIOD)
      ).to.be.revertedWithCustomError(endorsementPool, "Unauthorized").withArgs(unauthorized.address);
    });

    it("should reject clearConflict by non-owner", async function () {
      await expect(
        endorsementPool.connect(unauthorized).clearConflict(endorser.address, target.address)
      ).to.be.revertedWithCustomError(endorsementPool, "Unauthorized").withArgs(unauthorized.address);
    });
  });

  /*//////////////////////////////////////////////////////////////
                        6. Endorsement List Query
  //////////////////////////////////////////////////////////////*/

  describe("Endorsement List Queries", function () {
    beforeEach(async function () {
      await endorsementPool
        .connect(endorser)
        .submitEndorsement(target.address, EndorsementType.COLLEAGUE, MINIMUM_STAKE, VALID_SIGNALS);
      await endorsementPool
        .connect(endorser)
        .submitEndorsement(user1.address, EndorsementType.CLIENT, MINIMUM_STAKE, VALID_SIGNALS);
      await endorsementPool
        .connect(user2)
        .submitEndorsement(target.address, EndorsementType.PEER, MINIMUM_STAKE, VALID_SIGNALS);
    });

    it("should return correct endorser endorsement IDs", async function () {
      const endorserIds = await endorsementPool.getEndorserEndorsements(endorser.address);
      expect(endorserIds.length).to.equal(2);
      expect(endorserIds[0]).to.equal(1);
      expect(endorserIds[1]).to.equal(2);
    });

    it("should return correct target endorsement IDs", async function () {
      const targetIds = await endorsementPool.getTargetEndorsements(target.address);
      expect(targetIds.length).to.equal(2);
      expect(targetIds[0]).to.equal(1);
      expect(targetIds[1]).to.equal(3);
    });

    it("should return empty array for user with no endorsements", async function () {
      expect(await endorsementPool.getEndorserEndorsements(unauthorized.address)).to.deep.equal([]);
      expect(await endorsementPool.getTargetEndorsements(unauthorized.address)).to.deep.equal([]);
    });

    it("should return correct endorsement details", async function () {
      const endorsement = await endorsementPool.getEndorsement(1);
      expect(endorsement.endorser).to.equal(endorser.address);
      expect(endorsement.target).to.equal(target.address);
    });

    it("should revert for non-existent endorsement", async function () {
      await expect(endorsementPool.getEndorsement(999))
        .to.be.revertedWithCustomError(endorsementPool, "EndorsementNotFound").withArgs(999);
    });

    it("should return correct batch endorsements", async function () {
      const batch = await endorsementPool.batchGetEndorsements([1, 2, 3]);
      expect(batch.length).to.equal(3);
      expect(batch[0].endorser).to.equal(endorser.address);
      expect(batch[1].endorser).to.equal(endorser.address);
      expect(batch[2].endorser).to.equal(user2.address);
    });
  });

  /*//////////////////////////////////////////////////////////////
                        7. Authorization Checks
  //////////////////////////////////////////////////////////////*/

  describe("Authorization Checks", function () {
    it("should set owner to deployer", async function () {
      expect(await endorsementPool.owner()).to.equal(owner.address);
    });

    it("should allow owner to transfer ownership", async function () {
      await endorsementPool.transferOwnership(user1.address);
      expect(await endorsementPool.owner()).to.equal(user1.address);
    });

    it("should reject ownership transfer to zero address", async function () {
      await expect(
        endorsementPool.transferOwnership(ethers.ZeroAddress)
      ).to.be.revertedWithCustomError(endorsementPool, "Unauthorized").withArgs(ethers.ZeroAddress);
    });

    it("should reject transferOwnership by non-owner", async function () {
      await expect(
        endorsementPool.connect(unauthorized).transferOwnership(user1.address)
      ).to.be.revertedWithCustomError(endorsementPool, "Unauthorized").withArgs(unauthorized.address);
    });

    it("should allow owner to act as verifier", async function () {
      await endorsementPool
        .connect(endorser)
        .submitEndorsement(target.address, EndorsementType.COLLEAGUE, MINIMUM_STAKE, VALID_SIGNALS);

      // Owner should be able to verify without being explicitly added
      await expect(endorsementPool.connect(owner).verifyEndorsement(1, true))
        .to.emit(endorsementPool, "EndorsementVerified")
        .withArgs(1, owner.address, true);
    });

    it("should reject verifyEndorsement by non-verifier non-owner", async function () {
      await endorsementPool
        .connect(endorser)
        .submitEndorsement(target.address, EndorsementType.COLLEAGUE, MINIMUM_STAKE, VALID_SIGNALS);

      await expect(
        endorsementPool.connect(unauthorized).verifyEndorsement(1, true)
      ).to.be.revertedWithCustomError(endorsementPool, "Unauthorized").withArgs(unauthorized.address);
    });

    it("should reject setCredentialURI by non-owner", async function () {
      await endorsementPool
        .connect(endorser)
        .submitEndorsement(target.address, EndorsementType.COLLEAGUE, MINIMUM_STAKE, VALID_SIGNALS);
      await endorsementPool.addVerifier(verifier.address);
      await endorsementPool.connect(verifier).verifyEndorsement(1, true);

      await expect(
        endorsementPool.connect(unauthorized).setCredentialURI(1, "https://example.com")
      ).to.be.revertedWithCustomError(endorsementPool, "Unauthorized").withArgs(unauthorized.address);
    });
  });

  /*//////////////////////////////////////////////////////////////
                        8. Verify Endorsement Flow
  //////////////////////////////////////////////////////////////*/

  describe("verifyEndorsement", function () {
    beforeEach(async function () {
      await endorsementPool
        .connect(endorser)
        .submitEndorsement(target.address, EndorsementType.COLLEAGUE, MINIMUM_STAKE, VALID_SIGNALS);
      await endorsementPool.addVerifier(verifier.address);
    });

    it("should allow verifier to approve endorsement and mint credential", async function () {
      const tx = await endorsementPool.connect(verifier).verifyEndorsement(1, true);
      await expect(tx)
        .to.emit(endorsementPool, "EndorsementVerified")
        .withArgs(1, verifier.address, true);

      const endorsement = await endorsementPool.getEndorsement(1);
      expect(endorsement.status).to.equal(EndorsementStatus.VERIFIED);
      expect(await endorsementPool.getEndorsementCredential(1)).to.equal(1);
      expect(await endorsementPool.holderOf(1)).to.equal(target.address);
    });

    it("should allow verifier to reject endorsement without minting credential", async function () {
      await endorsementPool.connect(verifier).verifyEndorsement(1, false);
      const endorsement = await endorsementPool.getEndorsement(1);
      expect(endorsement.status).to.equal(EndorsementStatus.REJECTED);
      expect(await endorsementPool.getEndorsementCredential(1)).to.equal(0);
    });

    it("should reject verification of non-existent endorsement", async function () {
      await expect(
        endorsementPool.connect(verifier).verifyEndorsement(999, true)
      ).to.be.revertedWithCustomError(endorsementPool, "EndorsementNotFound").withArgs(999);
    });

    it("should reject double verification", async function () {
      await endorsementPool.connect(verifier).verifyEndorsement(1, true);
      await expect(
        endorsementPool.connect(verifier).verifyEndorsement(1, true)
      ).to.be.revertedWithCustomError(endorsementPool, "InvalidEndorsementStatus").withArgs(1, EndorsementStatus.VERIFIED);
    });

    it("should reject verification after window expires", async function () {
      await time.increase(VERIFICATION_WINDOW + 1);
      await expect(
        endorsementPool.connect(verifier).verifyEndorsement(1, true)
      ).to.be.revertedWithCustomError(endorsementPool, "InvalidEndorsementStatus").withArgs(1, EndorsementStatus.PENDING);
    });
  });

  /*//////////////////////////////////////////////////////////////
                        9. Integration with ResourceEconomy
  //////////////////////////////////////////////////////////////*/

  describe("ResourceEconomy Integration", function () {
    it("should have ResourceEconomy deployed and EndorsementPool authorized", async function () {
      expect(await resourceEconomy.authorizedContracts(await endorsementPool.getAddress())).to.be.true;
    });

    it("should allow minting resources through ResourceEconomy", async function () {
      await resourceEconomy.mint(user1.address, ResourceType.API_CREDIT, 5000, "test");
      expect(await resourceEconomy.balanceOf(user1.address, ResourceType.API_CREDIT)).to.equal(5000);
    });
  });
});
