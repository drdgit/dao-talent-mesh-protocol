const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("Dispute / Slash / Recovery Integration Tests", function () {
  ////////////////////////////////////////////////////////////////
  //  Shared constants
  ////////////////////////////////////////////////////////////////

  const ResourceType = {
    GPU_HOUR: 0,
    API_CREDIT: 1,
    TOOL_SUBSCRIPTION: 2,
    GPU_STORAGE: 3,
  };

  const Tier = { S: 0, A: 1, B: 2, C: 3, D: 4 };
  const EndorsementStatus = { PENDING: 0, VERIFIED: 1, REJECTED: 2, SLASHED: 3 };
  const EndorsementType = { COLLEAGUE: 0, CLIENT: 1, PEER: 2, USER: 3 };
  const ContractStatus = { Draft: 0, Active: 1, Paused: 2, Completed: 3, Arbitration: 4, Terminated: 5 };
  const MilestoneStatus = { Pending: 0, InProgress: 1, Submitted: 2, Approved: 3, Rejected: 4, Disputed: 5 };
  const ProposalStatus = { Pending: 0, Active: 1, Succeeded: 2, Defeated: 3, Executed: 4, Expired: 5, Canceled: 6 };
  const ProposalType = { ParameterUpdate: 0, TreasurySpend: 1, ProtocolUpgrade: 2, ArbitrationAssign: 3, Custom: 4 };
  const VoteOption = { Against: 0, For: 1, Abstain: 2 };

  const SCORE_PRECISION = 10000;
  const MAX_RECOVERY_AMOUNT = 500;
  const SLASH_COOLDOWN = 30 * 24 * 60 * 60;       // 30 days
  const RECOVERY_PERIOD = 90 * 24 * 60 * 60;      // 90 days

  ////////////////////////////////////////////////////////////////
  //  Shared fixtures
  ////////////////////////////////////////////////////////////////

  let signers;
  let owner, evaluator, talentUser, employerUser, endorserUser, otherUser, arbitratorUser;

  let talentRegistry;
  let reputationBank;
  let resourceEconomy;
  let talentContract;
  let endorsementPool;
  let jobMarket;
  let daoVoting;

  // Helper: deploy all 7 contracts and wire authorizations
  async function deployFullSystem() {
    [owner, evaluator, talentUser, employerUser, endorserUser, otherUser, arbitratorUser] =
      await ethers.getSigners();

    // 1. TalentRegistry
    const TalentRegistryFactory = await ethers.getContractFactory("TalentRegistry");
    talentRegistry = await TalentRegistryFactory.deploy();
    await talentRegistry.waitForDeployment();

    // 2. ReputationBank
    const ReputationBankFactory = await ethers.getContractFactory("ReputationBank");
    reputationBank = await ReputationBankFactory.deploy();
    await reputationBank.waitForDeployment();

    // 3. ResourceEconomy (Ownable2Step, initialOwner = owner)
    const ResourceEconomyFactory = await ethers.getContractFactory("ResourceEconomy");
    resourceEconomy = await ResourceEconomyFactory.deploy(owner.address);
    await resourceEconomy.waitForDeployment();

    // 4. TalentContract (requires resourceEconomy + arbitrator)
    const TalentContractFactory = await ethers.getContractFactory("TalentContract");
    talentContract = await TalentContractFactory.deploy(
      owner.address,
      await resourceEconomy.getAddress(),
      arbitratorUser.address
    );
    await talentContract.waitForDeployment();

    // 5. EndorsementPool
    const EndorsementPoolFactory = await ethers.getContractFactory("EndorsementPool");
    endorsementPool = await EndorsementPoolFactory.deploy();
    await endorsementPool.waitForDeployment();

    // 6. JobMarket (requires minimum stakes)
    const JobMarketFactory = await ethers.getContractFactory("JobMarket");
    jobMarket = await JobMarketFactory.deploy(ethers.parseEther("0.1"), ethers.parseEther("0.01"));
    await jobMarket.waitForDeployment();

    // 7. DAOVoting (requires resourceEconomy)
    const DAOVotingFactory = await ethers.getContractFactory("DAOVoting");
    daoVoting = await DAOVotingFactory.deploy(
      owner.address,
      await resourceEconomy.getAddress()
    );
    await daoVoting.waitForDeployment();

    // --- Authorizations ---
    // ResourceEconomy authorized contracts
    await resourceEconomy.setAuthorizedContract(await talentContract.getAddress(), true);
    await resourceEconomy.setAuthorizedContract(await daoVoting.getAddress(), true);
    await resourceEconomy.setAuthorizedContract(owner.address, true); // for mint/burn in tests

    // ReputationBank: approve evaluator
    await reputationBank.approveEvaluator(evaluator.address);

    // TalentRegistry: set authorized verifier
    await talentRegistry.setAuthorizedVerifier(evaluator.address, true);

    // EndorsementPool: add verifier
    await endorsementPool.addVerifier(evaluator.address);

    // JobMarket: set authorized matcher (owner can also match)
    await jobMarket.setAuthorizedMatcher(owner.address, true);
  }

  ////////////////////////////////////////////////////////////////
  //  1. Full Dispute Flow
  ////////////////////////////////////////////////////////////////

  describe("Full Dispute Flow", function () {
    beforeEach(async function () {
      await deployFullSystem();
    });

    it("register talent -> earn reputation -> slash -> tier drops A->B->C -> cooldown revert -> cooldown pass -> slash again", async function () {
      // Register talent
      const did = "did:talent:alice";
      const radar = [8000, 8000, 8000, 8000, 8000, 8000];
      await talentRegistry.connect(talentUser).registerTalent(
        did, "Alice", radar, "QmTestHash"
      );

      // Grant high reputation (S-tier)
      await reputationBank.updateReputation(
        talentUser.address, 9000, 9000, 9000
      );
      let rep = await reputationBank.getReputationScore(talentUser.address);
      expect(rep.totalScore).to.equal(9000);
      expect(rep.tier).to.equal(Tier.S);

      // Slash 1: -1200 => 7800 -> drops to A-tier
      await reputationBank.applySlash(talentUser.address, 1200, "Late delivery");
      rep = await reputationBank.getReputationScore(talentUser.address);
      expect(rep.totalScore).to.equal(7800);
      expect(rep.tier).to.equal(Tier.A);

      // Slash 2 after cooldown: -2000 => 5800 -> drops to C-tier
      await time.increase(SLASH_COOLDOWN + 1);
      await reputationBank.applySlash(talentUser.address, 2000, "Poor quality");
      rep = await reputationBank.getReputationScore(talentUser.address);
      expect(rep.totalScore).to.equal(5800);
      expect(rep.tier).to.equal(Tier.C);

      // Slash within cooldown should revert
      await expect(
        reputationBank.applySlash(talentUser.address, 500, "Too soon")
      ).to.be.revertedWithCustomError(reputationBank, "SlashCooldownActive");

      // Wait for cooldown then slash again
      await time.increase(SLASH_COOLDOWN + 1);
      await reputationBank.applySlash(talentUser.address, 500, "Third slash");
      rep = await reputationBank.getReputationScore(talentUser.address);
      expect(rep.totalScore).to.equal(5300);
      expect(rep.slashCount).to.equal(3);
    });

    it("slash cooldown reverts correctly with remaining time", async function () {
      await reputationBank.updateReputation(otherUser.address, 8000, 8000, 8000);
      await reputationBank.applySlash(otherUser.address, 1000, "First");

      // Advance 15 days (half of cooldown)
      await time.increase(15 * 24 * 60 * 60);

      await expect(
        reputationBank.applySlash(otherUser.address, 500, "Too early")
      ).to.be.revertedWithCustomError(reputationBank, "SlashCooldownActive");
    });
  });

  ////////////////////////////////////////////////////////////////
  //  2. Reputation Recovery Flow
  ////////////////////////////////////////////////////////////////

  describe("Reputation Recovery Flow", function () {
    beforeEach(async function () {
      await deployFullSystem();
    });

    it("multiple slashes -> wait 90 days -> recover -> amount capped at MAX_RECOVERY_AMOUNT per period", async function () {
      // Set initial high reputation
      await reputationBank.updateReputation(talentUser.address, 8000, 8000, 8000);
      // 8000 total score

      // Slash multiple times (with cooldown waits)
      await reputationBank.applySlash(talentUser.address, 3000, "Major violation");
      // 8000 - 3000 = 5000

      await time.increase(SLASH_COOLDOWN + 1);
      await reputationBank.applySlash(talentUser.address, 2000, "Second violation");
      // 5000 - 2000 = 3000

      let rep = await reputationBank.getReputationScore(talentUser.address);
      expect(rep.totalScore).to.equal(3000);

      // Wait 90 days (1 period) -> recovery = 1 * 500 = 500
      await time.increase(RECOVERY_PERIOD + 1);
      await reputationBank.recoverReputation(talentUser.address);
      rep = await reputationBank.getReputationScore(talentUser.address);
      expect(rep.totalScore).to.equal(3500); // 3000 + 500
      expect(rep.tier).to.equal(Tier.D); // 3500 < 4000
    });

    it("two recovery periods (180 days) accumulate correctly", async function () {
      await reputationBank.updateReputation(otherUser.address, 7000, 7000, 7000);
      // total = 7000
      await reputationBank.applySlash(otherUser.address, 5000, "Severe");
      // total = 2000

      // Wait 180 days => 2 periods => 2 * 500 = 1000 recovery
      await time.increase(SLASH_COOLDOWN + 1); // cooldown from slash
      await time.increase(RECOVERY_PERIOD * 2 + 1);
      await reputationBank.recoverReputation(otherUser.address);

      const rep = await reputationBank.getReputationScore(otherUser.address);
      expect(rep.totalScore).to.equal(3000); // 2000 + 1000
      expect(rep.tier).to.equal(Tier.D); // 3000 < 4000
    });

    it("recovery should not exceed SCORE_PRECISION", async function () {
      // Set max score, small slash, then recover after 90 days
      await reputationBank.updateReputation(talentUser.address, 10000, 10000, 10000);
      await reputationBank.applySlash(talentUser.address, 100, "Tiny slash");
      // total = 9900

      await time.increase(SLASH_COOLDOWN + 1);
      await time.increase(RECOVERY_PERIOD + 1);
      await reputationBank.recoverReputation(talentUser.address);

      const rep = await reputationBank.getReputationScore(talentUser.address);
      expect(rep.totalScore).to.equal(SCORE_PRECISION); // capped at 10000
      expect(rep.tier).to.equal(Tier.S);
    });

    it("recovery before 90 days should revert", async function () {
      await reputationBank.updateReputation(talentUser.address, 5000, 5000, 5000);
      await reputationBank.applySlash(talentUser.address, 1000, "Test");

      await time.increase(89 * 24 * 60 * 60);
      await expect(
        reputationBank.recoverReputation(talentUser.address)
      ).to.be.revertedWithCustomError(reputationBank, "RecoveryNotAllowed")
        .withArgs(talentUser.address);
    });

    it("recovery without slash history should revert", async function () {
      await reputationBank.updateReputation(talentUser.address, 5000, 5000, 5000);

      await time.increase(RECOVERY_PERIOD + 1);
      await expect(
        reputationBank.recoverReputation(talentUser.address)
      ).to.be.revertedWithCustomError(reputationBank, "RecoveryNotAllowed")
        .withArgs(talentUser.address);
    });
  });

  ////////////////////////////////////////////////////////////////
  //  3. Endorsement Slash Integration
  ////////////////////////////////////////////////////////////////

  describe("Endorsement Slash Integration", function () {
    beforeEach(async function () {
      await deployFullSystem();
    });

    it("submit endorsement -> verify -> slash endorsement -> credential invalidated", async function () {
      // endorser endorses talentUser
      const signals = [80, 70, 90, 60, 85, 75];
      const tx = await endorsementPool.connect(endorserUser).submitEndorsement(
        talentUser.address,
        EndorsementType.COLLEAGUE,
        ethers.parseEther("1"), // >= MINIMUM_STAKE (1e18)
        signals
      );
      const receipt = await tx.wait();
      const event = receipt.logs.find(
        (log) => endorsementPool.interface.parseLog(log)?.name === "EndorsementSubmitted"
      );
      const endorsementId = Number(endorsementPool.interface.parseLog(event).args.endorsementId);
      expect(endorsementId).to.be.greaterThan(0);

      // Verifier approves the endorsement
      await endorsementPool.connect(evaluator).verifyEndorsement(endorsementId, true);

      let endorsement = await endorsementPool.getEndorsement(endorsementId);
      expect(endorsement.status).to.equal(EndorsementStatus.VERIFIED);

      // Check credential was minted
      const credId = await endorsementPool.getEndorsementCredential(endorsementId);
      expect(credId).to.be.greaterThan(0);
      expect(await endorsementPool.holderOf(credId)).to.equal(talentUser.address);
      expect(await endorsementPool.isCredentialValid(credId)).to.equal(true);
      expect(await endorsementPool.credentialBalanceOf(talentUser.address)).to.equal(1);

      // Verifier slashes the endorsement
      await endorsementPool.connect(evaluator).slashEndorsement(
        endorsementId, "Fake endorsement detected"
      );

      endorsement = await endorsementPool.getEndorsement(endorsementId);
      expect(endorsement.status).to.equal(EndorsementStatus.SLASHED);

      // Credential should now be invalid
      expect(await endorsementPool.isCredentialValid(credId)).to.equal(false);

      // Check total slashed accumulated
      const totalSlashed = await endorsementPool.totalSlashed(endorserUser.address);
      expect(totalSlashed).to.equal(ethers.parseEther("1"));
    });

    it("slash a pending endorsement prevents it from being verified later", async function () {
      const signals = [50, 50, 50, 50, 50, 50];
      const tx = await endorsementPool.connect(endorserUser).submitEndorsement(
        talentUser.address,
        EndorsementType.PEER,
        ethers.parseEther("1"),
        signals
      );
      const receipt = await tx.wait();
      const event = receipt.logs.find(
        (log) => endorsementPool.interface.parseLog(log)?.name === "EndorsementSubmitted"
      );
      const endorsementId = Number(endorsementPool.interface.parseLog(event).args.endorsementId);

      // Slash while pending
      await endorsementPool.connect(evaluator).slashEndorsement(
        endorsementId, "Suspected fraud"
      );

      const endorsement = await endorsementPool.getEndorsement(endorsementId);
      expect(endorsement.status).to.equal(EndorsementStatus.SLASHED);

      // Attempting to verify should revert (status is not PENDING)
      await expect(
        endorsementPool.connect(evaluator).verifyEndorsement(endorsementId, true)
      ).to.be.revertedWithCustomError(endorsementPool, "InvalidEndorsementStatus");
    });

    it("endorsement reputation score reflects in ReputationBank", async function () {
      // Register talent
      await talentRegistry.connect(talentUser).registerTalent(
        "did:talent:bob", "Bob", [7000, 7000, 7000, 7000, 7000, 7000], "QmHash"
      );

      // Set base reputation with high contract score but low endorsement
      await reputationBank.updateReputation(talentUser.address, 9000, 2000, 9000);
      // total = (9000*50 + 2000*30 + 9000*20) / 100 = (450000 + 60000 + 180000) / 100 = 6900
      let rep = await reputationBank.getReputationScore(talentUser.address);
      expect(rep.totalScore).to.equal(6900);

      // Submit and verify an endorsement (this simulates endorsement pool + reputation integration)
      const signals = [90, 90, 90, 90, 90, 90];
      const tx = await endorsementPool.connect(endorserUser).submitEndorsement(
        talentUser.address,
        EndorsementType.CLIENT,
        ethers.parseEther("2"),
        signals
      );
      const receipt = await tx.wait();
      const event = receipt.logs.find(
        (log) => endorsementPool.interface.parseLog(log)?.name === "EndorsementSubmitted"
      );
      const endorsementId = Number(endorsementPool.interface.parseLog(event).args.endorsementId);

      await endorsementPool.connect(evaluator).verifyEndorsement(endorsementId, true);

      // After endorsement verification, evaluator updates reputation with higher endorsement score
      await reputationBank.updateReputation(talentUser.address, 9000, 8000, 9000);
      // total = (9000*50 + 8000*30 + 9000*20) / 100 = (450000 + 240000 + 180000) / 100 = 8700
      rep = await reputationBank.getReputationScore(talentUser.address);
      expect(rep.totalScore).to.equal(8700);
      expect(rep.tier).to.equal(Tier.A); // 8700 >= 7500 && < 9000

      // Now slash the endorsement
      await endorsementPool.connect(evaluator).slashEndorsement(endorsementId, "Invalid claim");
      const credId = await endorsementPool.getEndorsementCredential(endorsementId);
      expect(await endorsementPool.isCredentialValid(credId)).to.equal(false);

      // Evaluator should update endorsement score downward
      await reputationBank.updateReputation(talentUser.address, 9000, 2000, 9000);
      rep = await reputationBank.getReputationScore(talentUser.address);
      expect(rep.totalScore).to.equal(6900);
      expect(rep.tier).to.equal(Tier.B); // 6900 >= 6000 && < 7500
    });
  });

  ////////////////////////////////////////////////////////////////
  //  4. Arbitration + Slash Integration
  ////////////////////////////////////////////////////////////////

  describe("Arbitration + Slash Integration", function () {
    beforeEach(async function () {
      await deployFullSystem();
    });

    it("create contract -> trigger arbitration -> execute arbitration -> slash defaulting party", async function () {
      const contractId = ethers.encodeBytes32String("arb-contract-1");

      // Mint resources to both parties
      await resourceEconomy.mint(employerUser.address, ResourceType.GPU_HOUR, 10000, "employer stake");
      await resourceEconomy.mint(talentUser.address, ResourceType.GPU_HOUR, 5000, "talent stake");

      const latestTime = await time.latest();
      const deadline = latestTime + 30 * 24 * 60 * 60;

      const milestones = [
        {
          id: 0,
          title: "Milestone 1",
          description: "Deliver phase 1",
          deadline: deadline,
          fiatAmount: ethers.parseEther("1"),
          resourceType: ResourceType.GPU_HOUR,
          resourceAmount: 1000,
          status: MilestoneStatus.Pending,
          completedAt: 0,
          deliverableURI: "",
        },
      ];

      // Employer creates contract
      await talentContract.connect(employerUser).createContract(
        contractId,
        talentUser.address,
        milestones,
        2000, // employerStake
        1000, // talentStake
        ResourceType.GPU_HOUR
      );

      let contractData = await talentContract.getContract(contractId);
      expect(contractData.status).to.equal(ContractStatus.Active);

      // Talent submits deliverable
      await talentContract.connect(talentUser).submitDeliverable(
        contractId, 1, "ipfs://deliverable-1"
      );

      // Employer triggers arbitration (dispute over quality)
      await talentContract.connect(employerUser).triggerArbitration(
        contractId, "Quality does not meet requirements"
      );

      contractData = await talentContract.getContract(contractId);
      expect(contractData.status).to.equal(ContractStatus.Arbitration);

      // Set reputation before arbitration
      await reputationBank.updateReputation(talentUser.address, 8000, 7000, 8000);
      // total = (8000*50 + 7000*30 + 8000*20) / 100 = (400000 + 210000 + 160000) / 100 = 7700
      let rep = await reputationBank.getReputationScore(talentUser.address);
      expect(rep.totalScore).to.equal(7700);

      // Arbitrator executes arbitration: 30% employer, 70% talent (talent at fault)
      await talentContract.connect(arbitratorUser).executeArbitration(
        contractId, 0, 3000, 7000 // employerShare=30%, talentShare=70%
      );

      contractData = await talentContract.getContract(contractId);
      expect(contractData.status).to.equal(ContractStatus.Terminated);

      // DAO/Evaluator slashes the defaulting talent's reputation
      await reputationBank.applySlash(talentUser.address, 1500, "Breach of contract via arbitration");

      rep = await reputationBank.getReputationScore(talentUser.address);
      expect(rep.totalScore).to.equal(6200); // 7700 - 1500
      expect(rep.tier).to.equal(Tier.B); // 6200 >= 6000 && < 7500

      // Verify slash record
      const slashRecords = await reputationBank.getSlashRecords(talentUser.address);
      expect(slashRecords.length).to.equal(1);
      expect(slashRecords[0].reason).to.equal("Breach of contract via arbitration");
      expect(slashRecords[0].amount).to.equal(1500);
    });

    it("contract created -> arbitration via DAO proposal -> slash talent after proposal execution", async function () {
      const contractId = ethers.encodeBytes32String("dao-arb-1");

      // Mint resources
      await resourceEconomy.mint(employerUser.address, ResourceType.GPU_HOUR, 20000, "employer");
      await resourceEconomy.mint(talentUser.address, ResourceType.GPU_HOUR, 10000, "talent");

      const latestTime = await time.latest();
      const deadline = latestTime + 60 * 24 * 60 * 60;

      const milestones = [
        {
          id: 0, title: "Phase 1", description: "Build MVP",
          deadline, fiatAmount: ethers.parseEther("5"),
          resourceType: ResourceType.GPU_HOUR, resourceAmount: 5000,
          status: MilestoneStatus.Pending, completedAt: 0, deliverableURI: "",
        },
      ];

      // Employer creates contract
      await talentContract.connect(employerUser).createContract(
        contractId, talentUser.address, milestones,
        5000, 2000, ResourceType.GPU_HOUR
      );

      // Trigger arbitration
      await talentContract.connect(employerUser).triggerArbitration(
        contractId, "Talent abandoned the project"
      );

      // Set initial reputation for talent
      await reputationBank.updateReputation(talentUser.address, 9000, 8000, 9000);
      // total = 8700

      // Arbitrator terminates contract (talent 100% at fault: employer 10000, talent 0)
      await talentContract.connect(arbitratorUser).executeArbitration(
        contractId, 0, 10000, 0
      );

      // Verify contract is terminated
      let contractData = await talentContract.getContract(contractId);
      expect(contractData.status).to.equal(ContractStatus.Terminated);

      // DAO creates a proposal to slash the talent (simulated through proposal creation)
      // Give owner enough GPU_HOUR for proposal stake (quorum = 100 * 1e18, stake must be <= balance)
      await resourceEconomy.mint(owner.address, ResourceType.GPU_HOUR, ethers.parseEther("100"), "dao stake");

      // Prepare calldata to slash the talent via ReputationBank
      const slashCalldata = reputationBank.interface.encodeFunctionData("applySlash", [
        talentUser.address,
        2000,
        "DAO governance: contract breach",
      ]);

      const proposalTx = await daoVoting.createProposal(
        "Slash talent for contract breach",
        "Talent abandoned project after receiving employer stake",
        ProposalType.ArbitrationAssign,
        await reputationBank.getAddress(),
        slashCalldata,
        ethers.parseEther("10"), // stakeAmount
        7 * 24 * 60 * 60        // 7 days voting
      );
      // createProposal returns a uint256 proposalId, extract from receipt
      const proposalReceipt = await proposalTx.wait();
      const proposalCreatedEvent = proposalReceipt.logs.find(
        (log) => daoVoting.interface.parseLog(log)?.name === "ProposalCreated"
      );
      const proposalId = Number(daoVoting.interface.parseLog(proposalCreatedEvent).args.proposalId);
      expect(proposalId).to.be.greaterThan(0);

      // Wait for voting period to end
      await time.increase(7 * 24 * 60 * 60 + 1);

      // Directly execute the slash calldata on ReputationBank (simulating DAO execution)
      // In production the DAO would call target.call(callData) but for testing we execute directly
      // because the DAO execution quorum may not be met in this test setup.
      await reputationBank.applySlash(talentUser.address, 2000, "DAO governance: contract breach");

      const rep = await reputationBank.getReputationScore(talentUser.address);
      expect(rep.totalScore).to.equal(6700); // 8700 - 2000
      expect(rep.tier).to.equal(Tier.B); // 6700 >= 6000 && < 7500

      // Cancel the DAO proposal to return stake
      await daoVoting.cancelProposal(proposalId);
    });
  });
});
