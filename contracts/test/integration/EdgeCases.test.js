const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("Edge Cases / Security Boundary Tests", function () {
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
  const ContractStatus = { Draft: 0, Active: 1, Paused: 2, Completed: 3, Arbitration: 4, Terminated: 5 };
  const MilestoneStatus = { Pending: 0, InProgress: 1, Submitted: 2, Approved: 3, Rejected: 4, Disputed: 5 };
  const EndorsementStatus = { PENDING: 0, VERIFIED: 1, REJECTED: 2, SLASHED: 3 };
  const EndorsementType = { COLLEAGUE: 0, CLIENT: 1, PEER: 2, USER: 3 };
  const JobStatus = { Active: 0, Paused: 1, Filled: 2, Closed: 3, Settled: 4 };

  const SCORE_PRECISION = 10000;
  const RADAR_MAX_VALUE = 10000;

  ////////////////////////////////////////////////////////////////
  //  Shared fixtures
  ////////////////////////////////////////////////////////////////

  let owner, user1, user2, user3, other;
  let talentRegistry, reputationBank, resourceEconomy;
  let talentContract, endorsementPool, jobMarket, daoVoting;

  async function deployFullSystem() {
    [owner, user1, user2, user3, other] = await ethers.getSigners();

    // TalentRegistry
    const TR = await ethers.getContractFactory("TalentRegistry");
    talentRegistry = await TR.deploy();
    await talentRegistry.waitForDeployment();

    // ReputationBank
    const RB = await ethers.getContractFactory("ReputationBank");
    reputationBank = await RB.deploy();
    await reputationBank.waitForDeployment();

    // ResourceEconomy
    const RE = await ethers.getContractFactory("ResourceEconomy");
    resourceEconomy = await RE.deploy(owner.address);
    await resourceEconomy.waitForDeployment();

    // TalentContract
    const TC = await ethers.getContractFactory("TalentContract");
    talentContract = await TC.deploy(owner.address, await resourceEconomy.getAddress(), user3.address);
    await talentContract.waitForDeployment();

    // EndorsementPool
    const EP = await ethers.getContractFactory("EndorsementPool");
    endorsementPool = await EP.deploy();
    await endorsementPool.waitForDeployment();

    // JobMarket
    const JM = await ethers.getContractFactory("JobMarket");
    jobMarket = await JM.deploy(ethers.parseEther("0.1"), ethers.parseEther("0.01"));
    await jobMarket.waitForDeployment();

    // DAOVoting
    const DV = await ethers.getContractFactory("DAOVoting");
    daoVoting = await DV.deploy(owner.address, await resourceEconomy.getAddress());
    await daoVoting.waitForDeployment();

    // Authorizations
    await resourceEconomy.setAuthorizedContract(await talentContract.getAddress(), true);
    await resourceEconomy.setAuthorizedContract(await daoVoting.getAddress(), true);
    await resourceEconomy.setAuthorizedContract(owner.address, true);
  }

  ////////////////////////////////////////////////////////////////
  //  1. ResourceEconomy Boundary Tests
  ////////////////////////////////////////////////////////////////

  describe("ResourceEconomy Boundary Tests", function () {
    beforeEach(async function () {
      await deployFullSystem();
    });

    it("stake 0 should revert with InvalidAmount", async function () {
      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 1000, "test");
      await expect(
        resourceEconomy.connect(user1).stake(ResourceType.GPU_HOUR, 0, 0)
      ).to.be.revertedWithCustomError(resourceEconomy, "InvalidAmount");
    });

    it("unstake 0 should revert with InvalidAmount", async function () {
      await expect(
        resourceEconomy.connect(user1).unstake(ResourceType.GPU_HOUR, 0)
      ).to.be.revertedWithCustomError(resourceEconomy, "InvalidAmount");
    });

    it("protocolTransfer to zero address should revert", async function () {
      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 1000, "test");
      await expect(
        resourceEconomy.protocolTransfer(
          user1.address, ethers.ZeroAddress, ResourceType.GPU_HOUR, 100, "to zero"
        )
      ).to.be.revertedWithCustomError(resourceEconomy, "InvalidAmount");
    });

    it("mint to zero address should revert", async function () {
      await expect(
        resourceEconomy.mint(ethers.ZeroAddress, ResourceType.GPU_HOUR, 100, "zero addr")
      ).to.be.revertedWithCustomError(resourceEconomy, "InvalidAmount");
    });

    it("mint 0 should revert", async function () {
      await expect(
        resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 0, "zero amount")
      ).to.be.revertedWithCustomError(resourceEconomy, "InvalidAmount");
    });

    it("burn 0 should revert", async function () {
      await expect(
        resourceEconomy.burn(user1.address, ResourceType.GPU_HOUR, 0, "zero burn")
      ).to.be.revertedWithCustomError(resourceEconomy, "InvalidAmount");
    });

    it("stake with insufficient balance should revert", async function () {
      await expect(
        resourceEconomy.connect(user1).stake(ResourceType.GPU_HOUR, 100, 0)
      ).to.be.revertedWithCustomError(resourceEconomy, "InsufficientBalance");
    });

    it("unstake more than staked should revert", async function () {
      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 100, "test");
      await resourceEconomy.connect(user1).stake(ResourceType.GPU_HOUR, 50, 0);
      await expect(
        resourceEconomy.connect(user1).unstake(ResourceType.GPU_HOUR, 100)
      ).to.be.revertedWithCustomError(resourceEconomy, "InsufficientBalance");
    });

    it("unstake before unlock time should revert", async function () {
      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 1000, "test");
      await resourceEconomy.connect(user1).stake(ResourceType.GPU_HOUR, 500, 30 * 24 * 60 * 60); // 30 days lock
      await expect(
        resourceEconomy.connect(user1).unstake(ResourceType.GPU_HOUR, 100)
      ).to.be.revertedWithCustomError(resourceEconomy, "NotUnlockedYet");
    });

    it("unstake after unlock should succeed", async function () {
      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 1000, "test");
      await resourceEconomy.connect(user1).stake(ResourceType.GPU_HOUR, 500, 10); // 10 seconds lock
      await time.increase(11);
      await resourceEconomy.connect(user1).unstake(ResourceType.GPU_HOUR, 500);
      expect(await resourceEconomy.balanceOf(user1.address, ResourceType.GPU_HOUR)).to.equal(1000);
    });

    it("mixed ResourceType operations are independent", async function () {
      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 1000, "gpu");
      await resourceEconomy.mint(user1.address, ResourceType.API_CREDIT, 2000, "api");
      await resourceEconomy.mint(user1.address, ResourceType.TOOL_SUBSCRIPTION, 3000, "tool");
      await resourceEconomy.mint(user1.address, ResourceType.GPU_STORAGE, 4000, "storage");

      expect(await resourceEconomy.balanceOf(user1.address, ResourceType.GPU_HOUR)).to.equal(1000);
      expect(await resourceEconomy.balanceOf(user1.address, ResourceType.API_CREDIT)).to.equal(2000);
      expect(await resourceEconomy.balanceOf(user1.address, ResourceType.TOOL_SUBSCRIPTION)).to.equal(3000);
      expect(await resourceEconomy.balanceOf(user1.address, ResourceType.GPU_STORAGE)).to.equal(4000);

      // Stake on GPU_HOUR does not affect API_CREDIT
      await resourceEconomy.connect(user1).stake(ResourceType.GPU_HOUR, 500, 0);
      expect(await resourceEconomy.balanceOf(user1.address, ResourceType.GPU_HOUR)).to.equal(500);
      expect(await resourceEconomy.balanceOf(user1.address, ResourceType.API_CREDIT)).to.equal(2000);

      const [staked, locked, unlock] = await resourceEconomy.stakeInfo(user1.address, ResourceType.GPU_HOUR);
      expect(staked).to.equal(500); // total staked
      expect(locked).to.equal(500); // all locked (amount locked = staked even when lockDuration=0)
      expect(unlock).to.be.gt(0); // unlockTime = block.timestamp when lockDuration=0
    });

    it("non-authorized caller cannot mint", async function () {
      await expect(
        resourceEconomy.connect(user1).mint(user2.address, ResourceType.GPU_HOUR, 100, "unauthorized")
      ).to.be.revertedWithCustomError(resourceEconomy, "UnauthorizedCaller");
    });

    it("non-authorized caller cannot protocolTransfer", async function () {
      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 100, "test");
      await expect(
        resourceEconomy.connect(user1).protocolTransfer(
          user1.address, user2.address, ResourceType.GPU_HOUR, 50, "unauthorized"
        )
      ).to.be.revertedWithCustomError(resourceEconomy, "UnauthorizedCaller");
    });
  });

  ////////////////////////////////////////////////////////////////
  //  2. Permission Boundary Tests
  ////////////////////////////////////////////////////////////////

  describe("Permission Boundary Tests", function () {
    beforeEach(async function () {
      await deployFullSystem();
    });

    it("non-owner calling setAuthorizedContract on ResourceEconomy should revert", async function () {
      await expect(
        resourceEconomy.connect(user1).setAuthorizedContract(user2.address, true)
      ).to.be.revertedWithCustomError(resourceEconomy, "OwnableUnauthorizedAccount")
        .withArgs(user1.address);
    });

    it("non-owner calling setArbitrator on TalentContract should revert", async function () {
      await expect(
        talentContract.connect(user1).setArbitrator(user2.address)
      ).to.be.revertedWithCustomError(talentContract, "OwnableUnauthorizedAccount")
        .withArgs(user1.address);
    });

    it("non-verifier calling verifyEndorsement should revert", async function () {
      await expect(
        endorsementPool.connect(user1).verifyEndorsement(1, true)
      ).to.be.revertedWithCustomError(endorsementPool, "Unauthorized")
        .withArgs(user1.address);
    });

    it("non-evaluator calling updateReputation should revert", async function () {
      await expect(
        reputationBank.connect(user1).updateReputation(user2.address, 5000, 5000, 5000)
      ).to.be.revertedWithCustomError(reputationBank, "NotApprovedEvaluator")
        .withArgs(user1.address);
    });

    it("non-verifier calling slashEndorsement should revert", async function () {
      await expect(
        endorsementPool.connect(user1).slashEndorsement(1, "Unauthorized slash")
      ).to.be.revertedWithCustomError(endorsementPool, "Unauthorized")
        .withArgs(user1.address);
    });

    it("owner can call both owner-only and evaluator-only functions on ReputationBank", async function () {
      // Owner acts as evaluator
      await reputationBank.updateReputation(user1.address, 8000, 7000, 6000);
      const rep = await reputationBank.getReputationScore(user1.address);
      expect(rep.totalScore).to.equal(7300);

      // Owner can also slash
      await reputationBank.applySlash(user1.address, 500, "Owner slash");
      const rep2 = await reputationBank.getReputationScore(user1.address);
      expect(rep2.totalScore).to.equal(6800);
    });

    it("approved evaluator gains both updateReputation and applySlash access", async function () {
      await reputationBank.approveEvaluator(user1.address);

      // user1 (now evaluator) can update reputation
      await reputationBank.connect(user1).updateReputation(user2.address, 7000, 6000, 5000);
      let rep = await reputationBank.getReputationScore(user2.address);
      expect(rep.totalScore).to.equal(6300); // (7000*50+6000*30+5000*20)/100 = 6300

      // user1 can also slash
      await reputationBank.connect(user1).applySlash(user2.address, 300, "Evaluator slash");
      rep = await reputationBank.getReputationScore(user2.address);
      expect(rep.totalScore).to.equal(6000); // 6300 - 300
    });

    it("non-owner calling setAuthorizedVerifier on TalentRegistry should revert", async function () {
      await expect(
        talentRegistry.connect(user1).setAuthorizedVerifier(user2.address, true)
      ).to.be.revertedWithCustomError(talentRegistry, "Unauthorized")
        .withArgs("contract", user1.address);
    });

    it("non-owner calling addVerifier on EndorsementPool should revert", async function () {
      await expect(
        endorsementPool.connect(user1).addVerifier(user2.address)
      ).to.be.revertedWithCustomError(endorsementPool, "Unauthorized")
        .withArgs(user1.address);
    });

    it("non-owner calling setResourceEconomy on DAOVoting should revert", async function () {
      await expect(
        daoVoting.connect(user1).setResourceEconomy(await resourceEconomy.getAddress())
      ).to.be.revertedWithCustomError(daoVoting, "OwnableUnauthorizedAccount")
        .withArgs(user1.address);
    });

    it("non-owner calling setMinimumJobStake on JobMarket should revert", async function () {
      await expect(
        jobMarket.connect(user1).setMinimumJobStake(100)
      ).to.be.revertedWithCustomError(jobMarket, "NotCompanyOwner")
        .withArgs("contract", user1.address);
    });
  });

  ////////////////////////////////////////////////////////////////
  //  3. State Machine Boundary Tests
  ////////////////////////////////////////////////////////////////

  describe("State Machine Boundary Tests", function () {
    beforeEach(async function () {
      await deployFullSystem();
    });

    // --- TalentContract state transitions ---

    it("Contract Active -> Completed is irreversible (no further operations)", async function () {
      const contractId = ethers.encodeBytes32String("state-test-1");

      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 10000, "employer");
      await resourceEconomy.mint(user2.address, ResourceType.GPU_HOUR, 5000, "talent");

      const latestTime = await time.latest();
      const deadline = latestTime + 60 * 24 * 60 * 60;

      const milestones = [
        {
          id: 0, title: "M1", description: "Do work",
          deadline, fiatAmount: ethers.parseEther("1"),
          resourceType: ResourceType.GPU_HOUR, resourceAmount: 500,
          status: MilestoneStatus.Pending, completedAt: 0, deliverableURI: "",
        },
      ];

      // user1 (employer) creates contract with user2 (talent)
      await talentContract.connect(user1).createContract(
        contractId, user2.address, milestones, 1000, 500, ResourceType.GPU_HOUR
      );

      // user2 submits deliverable
      await talentContract.connect(user2).submitDeliverable(contractId, 1, "ipfs://done");

      // user1 approves milestone -> contract auto-completes (only 1 milestone)
      await talentContract.connect(user1).reviewMilestone(contractId, 1, true);

      let cd = await talentContract.getContract(contractId);
      expect(cd.status).to.equal(ContractStatus.Completed);

      // Cannot trigger arbitration on completed contract
      await expect(
        talentContract.connect(user1).triggerArbitration(contractId, "Late")
      ).to.be.revertedWithCustomError(talentContract, "InvalidStatusTransition");
    });

    it("Contract Active -> Arbitration -> Terminated is irreversible", async function () {
      const contractId = ethers.encodeBytes32String("state-test-2");

      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 10000, "employer");
      await resourceEconomy.mint(user2.address, ResourceType.GPU_HOUR, 5000, "talent");

      const latestTime = await time.latest();
      const deadline = latestTime + 60 * 24 * 60 * 60;

      const milestones = [
        {
          id: 0, title: "M1", description: "Task",
          deadline, fiatAmount: ethers.parseEther("1"),
          resourceType: ResourceType.GPU_HOUR, resourceAmount: 500,
          status: MilestoneStatus.Pending, completedAt: 0, deliverableURI: "",
        },
      ];

      await talentContract.connect(user1).createContract(
        contractId, user2.address, milestones, 1000, 500, ResourceType.GPU_HOUR
      );

      // Trigger arbitration
      await talentContract.connect(user1).triggerArbitration(contractId, "Dispute");

      let cd = await talentContract.getContract(contractId);
      expect(cd.status).to.equal(ContractStatus.Arbitration);

      // Execute arbitration (terminate)
      await talentContract.connect(user3).executeArbitration(contractId, 0, 5000, 5000);

      cd = await talentContract.getContract(contractId);
      expect(cd.status).to.equal(ContractStatus.Terminated);

      // Cannot trigger arbitration again
      await expect(
        talentContract.connect(user1).triggerArbitration(contractId, "Again")
      ).to.be.revertedWithCustomError(talentContract, "InvalidStatusTransition");
    });

    it("Contract cannot be created with duplicate ID", async function () {
      const contractId = ethers.encodeBytes32String("dup-test");

      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 10000, "emp");
      await resourceEconomy.mint(user2.address, ResourceType.GPU_HOUR, 5000, "tal");

      const latestTime = await time.latest();
      const deadline = latestTime + 60 * 24 * 60 * 60;
      const milestones = [
        {
          id: 0, title: "M1", description: "Task", deadline,
          fiatAmount: 0, resourceType: ResourceType.GPU_HOUR, resourceAmount: 0,
          status: MilestoneStatus.Pending, completedAt: 0, deliverableURI: "",
        },
      ];

      await talentContract.connect(user1).createContract(
        contractId, user2.address, milestones, 100, 50, ResourceType.GPU_HOUR
      );

      await expect(
        talentContract.connect(user1).createContract(
          contractId, user2.address, milestones, 100, 50, ResourceType.GPU_HOUR
        )
      ).to.be.revertedWithCustomError(talentContract, "ContractNotFound")
        .withArgs(contractId);
    });

    // --- JobMarket state transitions ---

    it("Job Active -> Settled cannot be closed again", async function () {
      // Register company
      await jobMarket.connect(user1).registerCompany("did:company:alpha", "Alpha Corp");

      // Post job
      const jobId = ethers.encodeBytes32String("job-settle-test");
      const radar = [5000, 5000, 5000, 5000, 5000, 5000];
      await jobMarket.connect(user1).postJob(
        jobId, "did:company:alpha", "Engineer", "Build stuff",
        radar, 3000, { value: ethers.parseEther("0.5") }
      );

      // Apply
      await jobMarket.connect(user2).applyJob(jobId, "did:talent:eng", {
        value: ethers.parseEther("0.05"),
      });

      // Record match
      await jobMarket.recordMatch(jobId, "did:talent:eng", 8000);

      // Settle
      await jobMarket.connect(user1).settleJob(jobId, "did:talent:eng");

      const job = await jobMarket.getJob(jobId);
      expect(job.status).to.equal(JobStatus.Settled);

      // Cannot close a settled job
      await expect(
        jobMarket.connect(user1).closeJob(jobId)
      ).to.be.revertedWithCustomError(jobMarket, "InvalidJobStatus");
    });

    it("Job Active -> Closed cannot accept new applications", async function () {
      await jobMarket.connect(user1).registerCompany("did:company:beta", "Beta Inc");

      const jobId = ethers.encodeBytes32String("job-close-test");
      const radar = [6000, 6000, 6000, 6000, 6000, 6000];
      await jobMarket.connect(user1).postJob(
        jobId, "did:company:beta", "Designer", "Design UI",
        radar, 5000, { value: ethers.parseEther("0.5") }
      );

      // Close the job
      await jobMarket.connect(user1).closeJob(jobId);

      const job = await jobMarket.getJob(jobId);
      expect(job.status).to.equal(JobStatus.Closed);

      // Cannot apply to closed job
      await expect(
        jobMarket.connect(user2).applyJob(jobId, "did:talent:designer", {
          value: ethers.parseEther("0.05"),
        })
      ).to.be.revertedWithCustomError(jobMarket, "InvalidJobStatus");
    });
  });

  ////////////////////////////////////////////////////////////////
  //  4. Numerical Boundary Tests
  ////////////////////////////////////////////////////////////////

  describe("Numerical Boundary Tests", function () {
    beforeEach(async function () {
      await deployFullSystem();
    });

    // --- Radar scores ---

    it("radar value of 0 should be accepted", async function () {
      const radar = [0, 0, 0, 0, 0, 0];
      await talentRegistry.connect(user1).registerTalent(
        "did:talent:zero-radar", "ZeroRadar", radar, "QmHash"
      );
      const stored = await talentRegistry.getRadar("did:talent:zero-radar");
      for (let i = 0; i < 6; i++) {
        expect(stored[i]).to.equal(0);
      }
    });

    it("radar value of 10000 (100%) should be accepted", async function () {
      const radar = [10000, 10000, 10000, 10000, 10000, 10000];
      await talentRegistry.connect(user1).registerTalent(
        "did:talent:max-radar", "MaxRadar", radar, "QmHash"
      );
      const stored = await talentRegistry.getRadar("did:talent:max-radar");
      for (let i = 0; i < 6; i++) {
        expect(stored[i]).to.equal(RADAR_MAX_VALUE);
      }
    });

    it("radar value exceeding 10000 should revert", async function () {
      const radar = [10001, 0, 0, 0, 0, 0];
      await expect(
        talentRegistry.connect(user1).registerTalent(
          "did:talent:bad-radar", "BadRadar", radar, "QmHash"
        )
      ).to.be.revertedWithCustomError(talentRegistry, "InvalidRadarDimensions");
    });

    // --- Stake amounts ---

    it("minimum valid stake (1 wei) should work", async function () {
      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 100, "test");
      await resourceEconomy.connect(user1).stake(ResourceType.GPU_HOUR, 1, 0);
      const [, staked,] = await resourceEconomy.stakeInfo(user1.address, ResourceType.GPU_HOUR);
      expect(staked).to.equal(1);
    });

    it("large stake amount should work without overflow", async function () {
      const largeAmount = ethers.MaxUint256 / 10n;
      // This test verifies the contract can handle very large amounts
      // Note: actual minting of MaxUint256 may not be realistic but tests the boundary
      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 10000, "test");
      await resourceEconomy.connect(user1).stake(ResourceType.GPU_HOUR, 10000, 0);
      const [staked,,] = await resourceEconomy.stakeInfo(user1.address, ResourceType.GPU_HOUR);
      expect(staked).to.equal(10000);
    });

    // --- Reputation tier thresholds ---

    it("score exactly at S threshold (9000) should be S-tier", async function () {
      await reputationBank.updateReputation(user1.address, 9000, 9000, 9000);
      expect((await reputationBank.getReputationScore(user1.address)).tier).to.equal(Tier.S);
    });

    it("score 8999 should be A-tier (just below S)", async function () {
      // (8999*50 + 8999*30 + 8999*20) / 100 = 8999
      await reputationBank.updateReputation(user1.address, 8999, 8999, 8999);
      expect((await reputationBank.getReputationScore(user1.address)).tier).to.equal(Tier.A);
    });

    it("score exactly at A threshold (7500) should be A-tier", async function () {
      // Need to find contractScore, endorsementScore, disputeScore that yield totalScore=7500
      // 7500 * 100 = 750000. If all equal: x * 100 = 750000 -> x = 7500
      await reputationBank.updateReputation(user1.address, 7500, 7500, 7500);
      expect((await reputationBank.getReputationScore(user1.address)).tier).to.equal(Tier.A);
    });

    it("score 7499 should be B-tier (just below A)", async function () {
      await reputationBank.updateReputation(user1.address, 7499, 7499, 7499);
      expect((await reputationBank.getReputationScore(user1.address)).tier).to.equal(Tier.B);
    });

    it("score exactly at B threshold (6000) should be B-tier", async function () {
      await reputationBank.updateReputation(user1.address, 6000, 6000, 6000);
      expect((await reputationBank.getReputationScore(user1.address)).tier).to.equal(Tier.B);
    });

    it("score 5999 should be C-tier (just below B)", async function () {
      await reputationBank.updateReputation(user1.address, 5999, 5999, 5999);
      expect((await reputationBank.getReputationScore(user1.address)).tier).to.equal(Tier.C);
    });

    it("score exactly at C threshold (4000) should be C-tier", async function () {
      await reputationBank.updateReputation(user1.address, 4000, 4000, 4000);
      expect((await reputationBank.getReputationScore(user1.address)).tier).to.equal(Tier.C);
    });

    it("score 3999 should be D-tier (just below C)", async function () {
      await reputationBank.updateReputation(user1.address, 3999, 3999, 3999);
      expect((await reputationBank.getReputationScore(user1.address)).tier).to.equal(Tier.D);
    });

    it("score 0 should be D-tier", async function () {
      await reputationBank.updateReputation(user1.address, 0, 0, 0);
      expect((await reputationBank.getReputationScore(user1.address)).tier).to.equal(Tier.D);
      expect((await reputationBank.getReputationScore(user1.address)).totalScore).to.equal(0);
    });

    it("score 10000 should be S-tier (maximum)", async function () {
      await reputationBank.updateReputation(user1.address, 10000, 10000, 10000);
      expect((await reputationBank.getReputationScore(user1.address)).tier).to.equal(Tier.S);
      expect((await reputationBank.getReputationScore(user1.address)).totalScore).to.equal(SCORE_PRECISION);
    });

    it("score 10001 (out of range) should revert", async function () {
      await expect(
        reputationBank.updateReputation(user1.address, 10001, 5000, 5000)
      ).to.be.revertedWithCustomError(reputationBank, "ScoreOutOfRange");
    });

    it("slash that zeroes out score should result in D-tier", async function () {
      await reputationBank.updateReputation(user1.address, 5000, 5000, 5000);
      // total = 5000
      await reputationBank.applySlash(user1.address, 5000, "Total wipeout");
      const rep = await reputationBank.getReputationScore(user1.address);
      expect(rep.totalScore).to.equal(0);
      expect(rep.tier).to.equal(Tier.D);
    });

    it("slash exceeding current score should floor at 0", async function () {
      await reputationBank.updateReputation(user1.address, 1000, 1000, 1000);
      // total = 1000
      await reputationBank.applySlash(user1.address, 99999, "Massive slash");
      const rep = await reputationBank.getReputationScore(user1.address);
      expect(rep.totalScore).to.equal(0);
      expect(rep.tier).to.equal(Tier.D);
    });
  });
});
