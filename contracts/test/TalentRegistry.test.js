const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("TalentRegistry", function () {
  let talentRegistry;
  let owner, talent, verifier, other;

  const did = "did:mesh:alice";
  const name = "Alice";
  const radarData = [8000, 7500, 9000, 6500, 7000, 8500];
  const ipfsHash = "QmPlaceholderIpfsHash123456789";

  beforeEach(async function () {
    [owner, talent, verifier, other] = await ethers.getSigners();

    const TalentRegistry = await ethers.getContractFactory("TalentRegistry");
    talentRegistry = await TalentRegistry.deploy();
    await talentRegistry.waitForDeployment();

    // Authorize verifier
    await talentRegistry.setAuthorizedVerifier(verifier.address, true);
  });

  describe("Register Talent", function () {
    it("should allow a user to register talent", async function () {
      const tx = await talentRegistry
        .connect(talent)
        .registerTalent(did, name, radarData, ipfsHash);

      await expect(tx)
        .to.emit(talentRegistry, "TalentRegistered")
        .withArgs(did, talent.address, await time.latest());

      const profile = await talentRegistry.getTalent(did);
      expect(profile.name).to.equal(name);
      expect(profile.owner).to.equal(talent.address);
      expect(profile.active).to.equal(true);
      expect(profile.ipfsHash).to.equal(ipfsHash);
    });

    it("should reject duplicate DID registration", async function () {
      await talentRegistry.connect(talent).registerTalent(did, name, radarData, ipfsHash);

      await expect(
        talentRegistry.connect(other).registerTalent(did, "Bob", radarData, ipfsHash)
      ).to.be.revertedWithCustomError(talentRegistry, "TalentAlreadyRegistered");
    });

    it("should reject duplicate address registration", async function () {
      await talentRegistry.connect(talent).registerTalent(did, name, radarData, ipfsHash);

      await expect(
        talentRegistry.connect(talent).registerTalent("did:mesh:alice2", "Alice2", radarData, ipfsHash)
      ).to.be.revertedWithCustomError(talentRegistry, "TalentAlreadyRegistered");
    });

    it("should reject empty DID", async function () {
      await expect(
        talentRegistry.connect(talent).registerTalent("", name, radarData, ipfsHash)
      ).to.be.revertedWithCustomError(talentRegistry, "EmptyDID");
    });

    it("should reject radar data exceeding max value", async function () {
      const badRadar = [8000, 7500, 9000, 6500, 7000, 10001];
      await expect(
        talentRegistry.connect(talent).registerTalent(did, name, badRadar, ipfsHash)
      ).to.be.revertedWithCustomError(talentRegistry, "InvalidRadarDimensions");
    });
  });

  describe("Update Radar", function () {
    beforeEach(async function () {
      await talentRegistry.connect(talent).registerTalent(did, name, radarData, ipfsHash);
    });

    it("should allow talent to update radar", async function () {
      const newRadar = [8500, 7600, 9200, 6600, 7100, 8600];
      const tx = await talentRegistry.connect(talent).updateRadar(did, newRadar);

      await expect(tx).to.emit(talentRegistry, "RadarUpdated");

      const result = await talentRegistry.getRadar(did);
      for (let i = 0; i < 6; i++) {
        expect(result[i]).to.equal(newRadar[i]);
      }
    });

    it("should allow owner to update radar", async function () {
      const newRadar = [8500, 7600, 9200, 6600, 7100, 8600];
      await expect(talentRegistry.connect(owner).updateRadar(did, newRadar))
        .to.emit(talentRegistry, "RadarUpdated");
    });

    it("should reject unauthorized radar update", async function () {
      const newRadar = [8500, 7600, 9200, 6600, 7100, 8600];
      await expect(
        talentRegistry.connect(other).updateRadar(did, newRadar)
      ).to.be.revertedWithCustomError(talentRegistry, "Unauthorized");
    });

    it("should reject invalid radar values", async function () {
      const badRadar = [8500, 7600, 9200, 6600, 7100, 10001];
      await expect(
        talentRegistry.connect(talent).updateRadar(did, badRadar)
      ).to.be.revertedWithCustomError(talentRegistry, "InvalidRadarDimensions");
    });
  });

  describe("Verify Credential", function () {
    const credentialType = ethers.keccak256(ethers.toUtf8Bytes("SOLIDITY_DEV"));

    beforeEach(async function () {
      await talentRegistry.connect(talent).registerTalent(did, name, radarData, ipfsHash);
    });

    it("should allow authorized verifier to verify credential", async function () {
      const tx = await talentRegistry
        .connect(verifier)
        .verifyCredential(did, credentialType, verifier.address);

      await expect(tx)
        .to.emit(talentRegistry, "CredentialVerified")
        .withArgs(did, credentialType, verifier.address);

      expect(await talentRegistry.isVerified(did, credentialType)).to.equal(true);

      const cred = await talentRegistry.getCredential(did, credentialType);
      expect(cred.verifier).to.equal(verifier.address);
      expect(cred.valid).to.equal(true);
    });

    it("should allow owner to verify credential", async function () {
      await expect(
        talentRegistry.connect(owner).verifyCredential(did, credentialType, owner.address)
      ).to.emit(talentRegistry, "CredentialVerified");
    });

    it("should reject unauthorized verifier", async function () {
      await expect(
        talentRegistry.connect(other).verifyCredential(did, credentialType, other.address)
      ).to.be.revertedWithCustomError(talentRegistry, "Unauthorized");
    });

    it("should reject duplicate verification", async function () {
      await talentRegistry.connect(verifier).verifyCredential(did, credentialType, verifier.address);

      await expect(
        talentRegistry.connect(verifier).verifyCredential(did, credentialType, verifier.address)
      ).to.be.revertedWithCustomError(talentRegistry, "CredentialAlreadyVerified");
    });
  });

  describe("Query Functions", function () {
    beforeEach(async function () {
      await talentRegistry.connect(talent).registerTalent(did, name, radarData, ipfsHash);
    });

    it("should return correct talent count", async function () {
      expect(await talentRegistry.talentCount()).to.equal(1);
    });

    it("should return correct DID by address", async function () {
      expect(await talentRegistry.getDidByAddress(talent.address)).to.equal(did);
    });

    it("should check DID registration", async function () {
      expect(await talentRegistry.didRegistered(did)).to.equal(true);
      expect(await talentRegistry.didRegistered("did:mesh:unknown")).to.equal(false);
    });

    it("should return full talent profile", async function () {
      const profile = await talentRegistry.getTalent(did);
      expect(profile.name).to.equal(name);
      expect(profile.radarData.length).to.equal(6);
      expect(profile.ipfsHash).to.equal(ipfsHash);
      expect(profile.owner).to.equal(talent.address);
      expect(profile.active).to.equal(true);
    });
  });
});
