const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("TalentContract", function () {
  let owner, employer, talent, arbitrator, other;
  let resourceEconomy, talentContract;

  const CONTRACT_ID = ethers.encodeBytes32String("test-contract-1");
  const CONTRACT_ID_2 = ethers.encodeBytes32String("test-contract-2");

  const ResourceType = {
    GPU_HOUR: 0,
    API_CREDIT: 1,
    TOOL_SUBSCRIPTION: 2,
    GPU_STORAGE: 3,
  };

  const PaymentRail = {
    Fiat: 0,
    Resource: 1,
  };

  const ContractStatus = {
    Draft: 0,
    Active: 1,
    Paused: 2,
    Completed: 3,
    Arbitration: 4,
    Terminated: 5,
  };

  const MilestoneStatus = {
    Pending: 0,
    InProgress: 1,
    Submitted: 2,
    Approved: 3,
    Rejected: 4,
    Disputed: 5,
  };

  beforeEach(async function () {
    [owner, employer, talent, arbitrator, other] = await ethers.getSigners();

    const ResourceEconomyFactory = await ethers.getContractFactory("ResourceEconomy");
    resourceEconomy = await ResourceEconomyFactory.deploy(owner.address);
    await resourceEconomy.waitForDeployment();

    const TalentContractFactory = await ethers.getContractFactory("TalentContract");
    talentContract = await TalentContractFactory.deploy(
      owner.address,
      await resourceEconomy.getAddress(),
      arbitrator.address
    );
    await talentContract.waitForDeployment();

    await resourceEconomy.setAuthorizedContract(await talentContract.getAddress(), true);

    await resourceEconomy.mint(employer.address, ResourceType.GPU_HOUR, 100000, "test mint employer");
    await resourceEconomy.mint(talent.address, ResourceType.GPU_HOUR, 100000, "test mint talent");
  });

  function makeMilestone(overrides = {}) {
    return [
      overrides.id || 0,
      overrides.title || "Test Milestone",
      overrides.description || "Test Description",
      overrides.deadline || 0,
      overrides.fiatAmount || ethers.parseEther("1"),
      overrides.resourceType !== undefined ? overrides.resourceType : ResourceType.GPU_HOUR,
      overrides.resourceAmount || 1000,
      overrides.status || MilestoneStatus.Pending,
      overrides.completedAt || 0,
      overrides.deliverableURI || "",
    ];
  }

  async function createDefaultContract(overrides = {}) {
    const latestTime = await time.latest();
    const milestones = overrides.milestones || [
      makeMilestone({ deadline: latestTime + 86400 }),
    ];
    const employerStake = overrides.employerStake !== undefined ? overrides.employerStake : 500;
    const talentStake = overrides.talentStake !== undefined ? overrides.talentStake : 500;
    const resourceType = overrides.resourceType !== undefined ? overrides.resourceType : ResourceType.GPU_HOUR;
    const contractId = overrides.contractId || CONTRACT_ID;
    const talentAddr = overrides.talent || talent.address;

    const tx = await talentContract.connect(employer).createContract(
      contractId,
      talentAddr,
      milestones,
      employerStake,
      talentStake,
      resourceType
    );
    await tx.wait();
    return { contractId, milestones, employerStake, talentStake, resourceType };
  }

  describe("Deployment", function () {
    it("should set the correct owner", async function () {
      expect(await talentContract.owner()).to.equal(owner.address);
    });

    it("should set the correct resource economy address", async function () {
      expect(await talentContract.resourceEconomy()).to.equal(await resourceEconomy.getAddress());
    });

    it("should set the correct arbitrator", async function () {
      expect(await talentContract.arbitrator()).to.equal(arbitrator.address);
    });
  });

  describe("Contract Creation (createContract)", function () {
    it("should create a contract successfully with employer and talent stakes", async function () {
      const latestTime = await time.latest();
      const milestones = [makeMilestone({ deadline: latestTime + 86400 })];
      const employerStake = 500;
      const talentStake = 300;

      await expect(
        talentContract.connect(employer).createContract(
          CONTRACT_ID,
          talent.address,
          milestones,
          employerStake,
          talentStake,
          ResourceType.GPU_HOUR
        )
      )
        .to.emit(talentContract, "ContractCreated")
        .withArgs(CONTRACT_ID, employer.address, talent.address, milestones[0][4], milestones[0][6])
        .and.to.emit(talentContract, "ContractStatusChanged")
        .withArgs(CONTRACT_ID, ContractStatus.Draft, ContractStatus.Active);

      const contractData = await talentContract.getContract(CONTRACT_ID);
      expect(contractData.employer).to.equal(employer.address);
      expect(contractData.talent).to.equal(talent.address);
      expect(contractData.status).to.equal(ContractStatus.Active);
      expect(contractData.milestoneCount).to.equal(1);
      expect(contractData.employerStake).to.equal(employerStake);
      expect(contractData.talentStake).to.equal(talentStake);
      expect(contractData.stakeResourceType).to.equal(ResourceType.GPU_HOUR);
    });

    it("should create contract without stakes when stakes are zero", async function () {
      const latestTime = await time.latest();
      const milestones = [makeMilestone({ deadline: latestTime + 86400 })];

      await expect(
        talentContract.connect(employer).createContract(
          CONTRACT_ID,
          talent.address,
          milestones,
          0,
          0,
          ResourceType.GPU_HOUR
        )
      ).to.emit(talentContract, "ContractCreated");
    });

    it("should revert if contract already exists", async function () {
      await createDefaultContract();

      const latestTime = await time.latest();
      const milestones = [makeMilestone({ deadline: latestTime + 86400 })];

      await expect(
        talentContract.connect(employer).createContract(
          CONTRACT_ID,
          talent.address,
          milestones,
          100,
          100,
          ResourceType.GPU_HOUR
        )
      ).to.be.revertedWithCustomError(talentContract, "ContractNotFound");
    });

    it("should revert if talent is zero address", async function () {
      const latestTime = await time.latest();
      const milestones = [makeMilestone({ deadline: latestTime + 86400 })];

      await expect(
        talentContract.connect(employer).createContract(
          CONTRACT_ID,
          ethers.ZeroAddress,
          milestones,
          100,
          100,
          ResourceType.GPU_HOUR
        )
      ).to.be.revertedWithCustomError(talentContract, "InvalidStatusTransition");
    });

    it("should revert if talent is the same as employer (msg.sender)", async function () {
      const latestTime = await time.latest();
      const milestones = [makeMilestone({ deadline: latestTime + 86400 })];

      await expect(
        talentContract.connect(employer).createContract(
          CONTRACT_ID,
          employer.address,
          milestones,
          100,
          100,
          ResourceType.GPU_HOUR
        )
      ).to.be.revertedWithCustomError(talentContract, "InvalidStatusTransition");
    });

    it("should revert if milestones array is empty", async function () {
      await expect(
        talentContract.connect(employer).createContract(
          CONTRACT_ID,
          talent.address,
          [],
          100,
          100,
          ResourceType.GPU_HOUR
        )
      ).to.be.revertedWithCustomError(talentContract, "MilestoneNotFound");
    });

    it("should revert if employer has insufficient balance for stake", async function () {
      const latestTime = await time.latest();
      const milestones = [makeMilestone({ deadline: latestTime + 86400 })];

      await expect(
        talentContract.connect(other).createContract(
          CONTRACT_ID,
          talent.address,
          milestones,
          100,
          100,
          ResourceType.GPU_HOUR
        )
      ).to.be.revertedWith("Employer stake transfer failed");
    });

    it("should revert if talent has insufficient balance for stake", async function () {
      const latestTime = await time.latest();
      const milestones = [makeMilestone({ deadline: latestTime + 86400 })];

      await expect(
        talentContract.connect(employer).createContract(
          CONTRACT_ID,
          other.address,
          milestones,
          100,
          100,
          ResourceType.GPU_HOUR
        )
      ).to.be.revertedWith("Talent stake transfer failed");
    });

    it("should store milestones with sequential ids starting from 1", async function () {
      const latestTime = await time.latest();
      const milestones = [
        makeMilestone({ deadline: latestTime + 86400, title: "M1" }),
        makeMilestone({ deadline: latestTime + 172800, title: "M2" }),
      ];

      await talentContract.connect(employer).createContract(
        CONTRACT_ID,
        talent.address,
        milestones,
        100,
        100,
        ResourceType.GPU_HOUR
      );

      const m1 = await talentContract.getMilestone(CONTRACT_ID, 1);
      expect(m1.id).to.equal(1);
      expect(m1.title).to.equal("M1");
      expect(m1.status).to.equal(MilestoneStatus.Pending);

      const m2 = await talentContract.getMilestone(CONTRACT_ID, 2);
      expect(m2.id).to.equal(2);
      expect(m2.title).to.equal("M2");
      expect(m2.status).to.equal(MilestoneStatus.Pending);
    });
  });

  describe("Milestone Submission (submitDeliverable)", function () {
    beforeEach(async function () {
      await createDefaultContract();
    });

    it("should allow talent to submit deliverable", async function () {
      await expect(
        talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://QmTest")
      )
        .to.emit(talentContract, "MilestoneStatusChanged")
        .withArgs(CONTRACT_ID, 1, MilestoneStatus.Pending, MilestoneStatus.Submitted);

      const m = await talentContract.getMilestone(CONTRACT_ID, 1);
      expect(m.status).to.equal(MilestoneStatus.Submitted);
      expect(m.deliverableURI).to.equal("ipfs://QmTest");
    });

    it("should allow resubmission after rejection", async function () {
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://v1");
      await talentContract.connect(employer).reviewMilestone(CONTRACT_ID, 1, false);

      await expect(
        talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://v2")
      )
        .to.emit(talentContract, "MilestoneStatusChanged")
        .withArgs(CONTRACT_ID, 1, MilestoneStatus.Rejected, MilestoneStatus.Submitted);
    });

    it("should revert if called by employer", async function () {
      await expect(
        talentContract.connect(employer).submitDeliverable(CONTRACT_ID, 1, "ipfs://Test")
      ).to.be.revertedWithCustomError(talentContract, "NotParty");
    });

    it("should revert if called by non-party", async function () {
      await expect(
        talentContract.connect(other).submitDeliverable(CONTRACT_ID, 1, "ipfs://Test")
      ).to.be.revertedWithCustomError(talentContract, "NotParty");
    });

    it("should revert if contract does not exist", async function () {
      await expect(
        talentContract.connect(talent).submitDeliverable(CONTRACT_ID_2, 1, "ipfs://Test")
      ).to.be.revertedWithCustomError(talentContract, "ContractNotFound");
    });

    it("should revert if milestone not found", async function () {
      await expect(
        talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 99, "ipfs://Test")
      ).to.be.revertedWithCustomError(talentContract, "MilestoneNotFound");
    });

    it("should revert if contract status is not Active", async function () {
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://v1");
      await talentContract.connect(employer).reviewMilestone(CONTRACT_ID, 1, true);

      await expect(
        talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://v2")
      ).to.be.revertedWithCustomError(talentContract, "InvalidStatusTransition");
    });
  });

  describe("Milestone Review (reviewMilestone)", function () {
    beforeEach(async function () {
      await createDefaultContract();
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://Test");
    });

    it("should allow employer to approve milestone", async function () {
      await expect(talentContract.connect(employer).reviewMilestone(CONTRACT_ID, 1, true))
        .to.emit(talentContract, "MilestoneStatusChanged")
        .withArgs(CONTRACT_ID, 1, MilestoneStatus.Submitted, MilestoneStatus.Approved)
        .and.to.emit(talentContract, "MilestoneCompleted")
        .withArgs(CONTRACT_ID, 1, employer.address)
        .and.to.emit(talentContract, "PaymentReleased")
        .withArgs(CONTRACT_ID, 1, PaymentRail.Fiat, ethers.parseEther("1"), talent.address)
        .and.to.emit(talentContract, "PaymentReleased")
        .withArgs(CONTRACT_ID, 1, PaymentRail.Resource, 1000, talent.address);

      const m = await talentContract.getMilestone(CONTRACT_ID, 1);
      expect(m.status).to.equal(MilestoneStatus.Approved);
      expect(m.completedAt).to.be.gt(0);

      const contractData = await talentContract.getContract(CONTRACT_ID);
      expect(contractData.status).to.equal(ContractStatus.Completed);
      expect(contractData.milestoneCount).to.equal(1);
    });

    it("should allow employer to reject milestone", async function () {
      await expect(talentContract.connect(employer).reviewMilestone(CONTRACT_ID, 1, false))
        .to.emit(talentContract, "MilestoneStatusChanged")
        .withArgs(CONTRACT_ID, 1, MilestoneStatus.Submitted, MilestoneStatus.Rejected);

      const m = await talentContract.getMilestone(CONTRACT_ID, 1);
      expect(m.status).to.equal(MilestoneStatus.Rejected);
    });

    it("should revert if called by talent", async function () {
      await expect(
        talentContract.connect(talent).reviewMilestone(CONTRACT_ID, 1, true)
      ).to.be.revertedWithCustomError(talentContract, "NotParty");
    });

    it("should revert if called by non-party", async function () {
      await expect(
        talentContract.connect(other).reviewMilestone(CONTRACT_ID, 1, true)
      ).to.be.revertedWithCustomError(talentContract, "NotParty");
    });

    it("should revert if milestone is not in Submitted status", async function () {
      await talentContract.connect(employer).reviewMilestone(CONTRACT_ID, 1, false);

      await expect(
        talentContract.connect(employer).reviewMilestone(CONTRACT_ID, 1, true)
      ).to.be.revertedWithCustomError(talentContract, "InvalidStatusTransition");
    });

    it("should revert if contract does not exist", async function () {
      await expect(
        talentContract.connect(employer).reviewMilestone(CONTRACT_ID_2, 1, true)
      ).to.be.revertedWithCustomError(talentContract, "ContractNotFound");
    });

    it("should complete contract when all milestones are approved", async function () {
      const latestTime = await time.latest();
      const milestones = [
        makeMilestone({ deadline: latestTime + 86400, title: "M1" }),
        makeMilestone({ deadline: latestTime + 172800, title: "M2" }),
      ];
      await createDefaultContract({ contractId: CONTRACT_ID_2, milestones });

      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID_2, 1, "ipfs://M1");
      await talentContract.connect(employer).reviewMilestone(CONTRACT_ID_2, 1, true);

      let contractData = await talentContract.getContract(CONTRACT_ID_2);
      expect(contractData.status).to.equal(ContractStatus.Active);
      expect(contractData.milestoneCount).to.equal(2); // total milestones = 2

      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID_2, 2, "ipfs://M2");
      await expect(talentContract.connect(employer).reviewMilestone(CONTRACT_ID_2, 2, true))
        .to.emit(talentContract, "ContractStatusChanged")
        .withArgs(CONTRACT_ID_2, ContractStatus.Active, ContractStatus.Completed);

      contractData = await talentContract.getContract(CONTRACT_ID_2);
      expect(contractData.status).to.equal(ContractStatus.Completed);
      expect(contractData.milestoneCount).to.equal(2);
    });

    it("should return stakes when contract is completed", async function () {
      const employerBalanceBefore = await resourceEconomy.balanceOf(employer.address, ResourceType.GPU_HOUR);
      const talentBalanceBefore = await resourceEconomy.balanceOf(talent.address, ResourceType.GPU_HOUR);

      await talentContract.connect(employer).reviewMilestone(CONTRACT_ID, 1, true);

      const employerBalanceAfter = await resourceEconomy.balanceOf(employer.address, ResourceType.GPU_HOUR);
      const talentBalanceAfter = await resourceEconomy.balanceOf(talent.address, ResourceType.GPU_HOUR);

      expect(employerBalanceAfter - employerBalanceBefore).to.equal(500);
      expect(talentBalanceAfter - talentBalanceBefore).to.equal(500);
    });
  });

  describe("Payment Release (releasePayment)", function () {
    beforeEach(async function () {
      await createDefaultContract();
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://Test");
      await talentContract.connect(employer).reviewMilestone(CONTRACT_ID, 1, true);
    });

    it("should revert with AlreadyPaid when trying to release fiat payment again", async function () {
      await expect(
        talentContract.connect(employer).releasePayment(CONTRACT_ID, 1, PaymentRail.Fiat)
      ).to.be.revertedWithCustomError(talentContract, "AlreadyPaid");
    });

    it("should revert with AlreadyPaid when trying to release resource payment again", async function () {
      await expect(
        talentContract.connect(talent).releasePayment(CONTRACT_ID, 1, PaymentRail.Resource)
      ).to.be.revertedWithCustomError(talentContract, "AlreadyPaid");
    });

    it("should revert if milestone is not approved", async function () {
      const latestTime = await time.latest();
      const milestones = [makeMilestone({ deadline: latestTime + 86400 })];
      await createDefaultContract({ contractId: CONTRACT_ID_2, milestones });

      await expect(
        talentContract.connect(employer).releasePayment(CONTRACT_ID_2, 1, PaymentRail.Fiat)
      ).to.be.revertedWithCustomError(talentContract, "SettlementNotReady");
    });

    it("should revert if called by non-party", async function () {
      await expect(
        talentContract.connect(other).releasePayment(CONTRACT_ID, 1, PaymentRail.Fiat)
      ).to.be.revertedWithCustomError(talentContract, "NotParty");
    });

    it("should allow talent to call releasePayment on approved milestone (reverts AlreadyPaid)", async function () {
      await expect(
        talentContract.connect(talent).releasePayment(CONTRACT_ID, 1, PaymentRail.Fiat)
      ).to.be.revertedWithCustomError(talentContract, "AlreadyPaid");
    });
  });

  describe("Auto Settlement (checkAutoSettlement + executeAutoSettlement)", function () {
    it("should return false before deadline + grace period", async function () {
      const latestTime = await time.latest();
      const milestones = [makeMilestone({ deadline: latestTime + 86400 })];
      await createDefaultContract({ milestones });
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://Test");

      expect(await talentContract.checkAutoSettlement(CONTRACT_ID, 1)).to.be.false;
    });

    it("should return true after deadline + grace period", async function () {
      const latestTime = await time.latest();
      const milestones = [makeMilestone({ deadline: latestTime + 100 })];
      await createDefaultContract({ milestones });
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://Test");

      await time.increase(100 + 7 * 86400 + 1);

      expect(await talentContract.checkAutoSettlement(CONTRACT_ID, 1)).to.be.true;
    });

    it("should execute auto settlement successfully", async function () {
      const latestTime = await time.latest();
      const milestones = [makeMilestone({ deadline: latestTime + 100 })];
      await createDefaultContract({ milestones });
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://Test");

      await time.increase(100 + 7 * 86400 + 1);

      await expect(talentContract.connect(other).executeAutoSettlement(CONTRACT_ID, 1))
        .to.emit(talentContract, "AutoSettlementTriggered")
        .withArgs(CONTRACT_ID, 1)
        .and.to.emit(talentContract, "MilestoneStatusChanged")
        .withArgs(CONTRACT_ID, 1, MilestoneStatus.Submitted, MilestoneStatus.Approved)
        .and.to.emit(talentContract, "MilestoneCompleted")
        .withArgs(CONTRACT_ID, 1, ethers.ZeroAddress)
        .and.to.emit(talentContract, "ContractStatusChanged")
        .withArgs(CONTRACT_ID, ContractStatus.Active, ContractStatus.Completed);

      const m = await talentContract.getMilestone(CONTRACT_ID, 1);
      expect(m.status).to.equal(MilestoneStatus.Approved);

      const contractData = await talentContract.getContract(CONTRACT_ID);
      expect(contractData.status).to.equal(ContractStatus.Completed);
    });

    it("should revert executeAutoSettlement if not ready", async function () {
      const latestTime = await time.latest();
      const milestones = [makeMilestone({ deadline: latestTime + 86400 })];
      await createDefaultContract({ milestones });
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://Test");

      await expect(
        talentContract.connect(other).executeAutoSettlement(CONTRACT_ID, 1)
      ).to.be.revertedWithCustomError(talentContract, "SettlementNotReady");
    });

    it("should revert if milestone is not submitted", async function () {
      const latestTime = await time.latest();
      const milestones = [makeMilestone({ deadline: latestTime + 100 })];
      await createDefaultContract({ milestones });

      await time.increase(100 + 7 * 86400 + 1);

      await expect(
        talentContract.connect(other).executeAutoSettlement(CONTRACT_ID, 1)
      ).to.be.revertedWithCustomError(talentContract, "SettlementNotReady");
    });

    it("should revert if contract is not active", async function () {
      const latestTime = await time.latest();
      const milestones = [makeMilestone({ deadline: latestTime + 100 })];
      await createDefaultContract({ milestones });
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://Test");
      await talentContract.connect(employer).reviewMilestone(CONTRACT_ID, 1, true);

      await time.increase(100 + 7 * 86400 + 1);

      await expect(
        talentContract.connect(other).executeAutoSettlement(CONTRACT_ID, 1)
      ).to.be.revertedWithCustomError(talentContract, "SettlementNotReady");
    });

    it("should return stakes after auto settlement completes contract", async function () {
      const latestTime = await time.latest();
      const milestones = [makeMilestone({ deadline: latestTime + 100 })];
      await createDefaultContract({ milestones, employerStake: 600, talentStake: 400 });
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://Test");

      const employerBalanceBefore = await resourceEconomy.balanceOf(employer.address, ResourceType.GPU_HOUR);
      const talentBalanceBefore = await resourceEconomy.balanceOf(talent.address, ResourceType.GPU_HOUR);

      await time.increase(100 + 7 * 86400 + 1);
      await talentContract.connect(other).executeAutoSettlement(CONTRACT_ID, 1);

      const employerBalanceAfter = await resourceEconomy.balanceOf(employer.address, ResourceType.GPU_HOUR);
      const talentBalanceAfter = await resourceEconomy.balanceOf(talent.address, ResourceType.GPU_HOUR);

      expect(employerBalanceAfter - employerBalanceBefore).to.equal(600);
      expect(talentBalanceAfter - talentBalanceBefore).to.equal(400);
    });
  });

  describe("Arbitration (triggerArbitration + executeArbitration)", function () {
    beforeEach(async function () {
      await createDefaultContract();
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://Test");
    });

    it("should allow employer to trigger arbitration", async function () {
      await expect(talentContract.connect(employer).triggerArbitration(CONTRACT_ID, "Dispute reason"))
        .to.emit(talentContract, "ArbitrationTriggered")
        .withArgs(CONTRACT_ID, employer.address, "Dispute reason", arbitrator.address)
        .and.to.emit(talentContract, "ContractStatusChanged")
        .withArgs(CONTRACT_ID, ContractStatus.Active, ContractStatus.Arbitration);

      const contractData = await talentContract.getContract(CONTRACT_ID);
      expect(contractData.status).to.equal(ContractStatus.Arbitration);
    });

    it("should allow talent to trigger arbitration", async function () {
      await expect(talentContract.connect(talent).triggerArbitration(CONTRACT_ID, "Talent dispute"))
        .to.emit(talentContract, "ArbitrationTriggered")
        .withArgs(CONTRACT_ID, talent.address, "Talent dispute", arbitrator.address);
    });

    it("should revert if non-party triggers arbitration", async function () {
      await expect(
        talentContract.connect(other).triggerArbitration(CONTRACT_ID, "Invalid")
      ).to.be.revertedWithCustomError(talentContract, "NotParty");
    });

    it("should revert if contract does not exist", async function () {
      await expect(
        talentContract.connect(employer).triggerArbitration(CONTRACT_ID_2, "Invalid")
      ).to.be.revertedWithCustomError(talentContract, "ContractNotFound");
    });

    it("should revert if contract status is not Active or Paused", async function () {
      await talentContract.connect(employer).reviewMilestone(CONTRACT_ID, 1, true);

      await expect(
        talentContract.connect(employer).triggerArbitration(CONTRACT_ID, "Too late")
      ).to.be.revertedWithCustomError(talentContract, "InvalidStatusTransition");
    });

    it("should allow arbitrator to execute arbitration", async function () {
      await talentContract.connect(employer).triggerArbitration(CONTRACT_ID, "Dispute");

      await expect(
        talentContract.connect(arbitrator).executeArbitration(CONTRACT_ID, 0, 5000, 5000)
      ).to.emit(talentContract, "ContractStatusChanged")
        .withArgs(CONTRACT_ID, ContractStatus.Arbitration, ContractStatus.Terminated);

      const contractData = await talentContract.getContract(CONTRACT_ID);
      expect(contractData.status).to.equal(ContractStatus.Terminated);
    });

    it("should allow owner to execute arbitration", async function () {
      await talentContract.connect(employer).triggerArbitration(CONTRACT_ID, "Dispute");

      await expect(
        talentContract.connect(owner).executeArbitration(CONTRACT_ID, 0, 3000, 7000)
      ).to.emit(talentContract, "ContractStatusChanged")
        .withArgs(CONTRACT_ID, ContractStatus.Arbitration, ContractStatus.Terminated);
    });

    it("should revert if non-arbitrator and non-owner tries to execute", async function () {
      await talentContract.connect(employer).triggerArbitration(CONTRACT_ID, "Dispute");

      await expect(
        talentContract.connect(other).executeArbitration(CONTRACT_ID, 0, 5000, 5000)
      ).to.be.revertedWithCustomError(talentContract, "NotParty");
    });

    it("should revert if shares do not sum to BASIS_POINTS", async function () {
      await talentContract.connect(employer).triggerArbitration(CONTRACT_ID, "Dispute");

      await expect(
        talentContract.connect(arbitrator).executeArbitration(CONTRACT_ID, 0, 4000, 5000)
      ).to.be.revertedWithCustomError(talentContract, "InvalidStatusTransition");
    });

    it("should revert if contract is not in Arbitration status", async function () {
      await expect(
        talentContract.connect(arbitrator).executeArbitration(CONTRACT_ID, 0, 5000, 5000)
      ).to.be.revertedWithCustomError(talentContract, "InvalidStatusTransition");
    });

    it("should distribute stakes according to shares", async function () {
      await createDefaultContract({
        contractId: CONTRACT_ID_2,
        employerStake: 10000,
        talentStake: 0,
      });
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID_2, 1, "ipfs://Test2");
      await talentContract.connect(employer).triggerArbitration(CONTRACT_ID_2, "Dispute");

      const employerBalanceBefore = await resourceEconomy.balanceOf(employer.address, ResourceType.GPU_HOUR);
      const talentBalanceBefore = await resourceEconomy.balanceOf(talent.address, ResourceType.GPU_HOUR);

      await talentContract.connect(arbitrator).executeArbitration(CONTRACT_ID_2, 0, 3000, 7000);

      const employerBalanceAfter = await resourceEconomy.balanceOf(employer.address, ResourceType.GPU_HOUR);
      const talentBalanceAfter = await resourceEconomy.balanceOf(talent.address, ResourceType.GPU_HOUR);

      expect(employerBalanceAfter - employerBalanceBefore).to.equal(3000);
      expect(talentBalanceAfter - talentBalanceBefore).to.equal(7000);
    });

    it("should record fiat payment for specified milestone during arbitration", async function () {
      await talentContract.connect(employer).triggerArbitration(CONTRACT_ID, "Dispute");

      await talentContract.connect(arbitrator).executeArbitration(CONTRACT_ID, 1, 5000, 5000);

      const payment = await talentContract.getPayment(CONTRACT_ID, 1, PaymentRail.Fiat);
      expect(payment.milestoneId).to.equal(1);
      expect(payment.rail).to.equal(PaymentRail.Fiat);
      expect(payment.amount).to.equal(ethers.parseEther("1"));
      expect(payment.releasedBy).to.equal(arbitrator.address);
    });

    it("should revert if specified milestone does not exist during arbitration", async function () {
      await talentContract.connect(employer).triggerArbitration(CONTRACT_ID, "Dispute");

      await expect(
        talentContract.connect(arbitrator).executeArbitration(CONTRACT_ID, 99, 5000, 5000)
      ).to.be.revertedWithCustomError(talentContract, "MilestoneNotFound");
    });

    it("should work with milestoneId 0 (overall arbitration)", async function () {
      await talentContract.connect(employer).triggerArbitration(CONTRACT_ID, "Dispute");

      await expect(
        talentContract.connect(arbitrator).executeArbitration(CONTRACT_ID, 0, 5000, 5000)
      ).to.emit(talentContract, "ContractStatusChanged")
        .withArgs(CONTRACT_ID, ContractStatus.Arbitration, ContractStatus.Terminated);

      const payment = await talentContract.getPayment(CONTRACT_ID, 1, PaymentRail.Fiat);
      expect(payment.amount).to.equal(0);
    });
  });

  describe("Query Functions", function () {
    it("getContract should return correct data", async function () {
      const latestTime = await time.latest();
      const milestones = [makeMilestone({ deadline: latestTime + 86400 })];
      await createDefaultContract({ milestones, employerStake: 600, talentStake: 400 });

      const data = await talentContract.getContract(CONTRACT_ID);
      expect(data.employer).to.equal(employer.address);
      expect(data.talent).to.equal(talent.address);
      expect(data.status).to.equal(ContractStatus.Active);
      expect(data.milestoneCount).to.equal(1);
      expect(data.employerStake).to.equal(600);
      expect(data.talentStake).to.equal(400);
      expect(data.stakeResourceType).to.equal(ResourceType.GPU_HOUR);
    });

    it("getContract should revert for non-existent contract", async function () {
      await expect(talentContract.getContract(CONTRACT_ID)).to.be.revertedWithCustomError(
        talentContract,
        "ContractNotFound"
      );
    });

    it("getMilestone should return correct data", async function () {
      const latestTime = await time.latest();
      const milestones = [
        makeMilestone({
          deadline: latestTime + 86400,
          title: "Dev Phase",
          description: "Build core",
          fiatAmount: ethers.parseEther("2"),
          resourceAmount: 2000,
        }),
      ];
      await createDefaultContract({ milestones });

      const m = await talentContract.getMilestone(CONTRACT_ID, 1);
      expect(m.id).to.equal(1);
      expect(m.title).to.equal("Dev Phase");
      expect(m.description).to.equal("Build core");
      expect(m.fiatAmount).to.equal(ethers.parseEther("2"));
      expect(m.resourceAmount).to.equal(2000);
      expect(m.status).to.equal(MilestoneStatus.Pending);
    });

    it("getMilestone should revert for non-existent milestone", async function () {
      await createDefaultContract();

      await expect(talentContract.getMilestone(CONTRACT_ID, 99)).to.be.revertedWithCustomError(
        talentContract,
        "MilestoneNotFound"
      );
    });

    it("getMilestone should revert for non-existent contract", async function () {
      await expect(talentContract.getMilestone(CONTRACT_ID, 1)).to.be.revertedWithCustomError(
        talentContract,
        "ContractNotFound"
      );
    });

    it("getPayment should return correct payment data after approval", async function () {
      await createDefaultContract();
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://Test");
      await talentContract.connect(employer).reviewMilestone(CONTRACT_ID, 1, true);

      const fiatPayment = await talentContract.getPayment(CONTRACT_ID, 1, PaymentRail.Fiat);
      expect(fiatPayment.milestoneId).to.equal(1);
      expect(fiatPayment.rail).to.equal(PaymentRail.Fiat);
      expect(fiatPayment.amount).to.equal(ethers.parseEther("1"));
      expect(fiatPayment.releasedBy).to.equal(employer.address);

      const resourcePayment = await talentContract.getPayment(CONTRACT_ID, 1, PaymentRail.Resource);
      expect(resourcePayment.milestoneId).to.equal(1);
      expect(resourcePayment.rail).to.equal(PaymentRail.Resource);
      expect(resourcePayment.amount).to.equal(1000);
      expect(resourcePayment.releasedBy).to.equal(employer.address);
    });

    it("getPayment should return empty payment for unreleased payment", async function () {
      await createDefaultContract();

      const payment = await talentContract.getPayment(CONTRACT_ID, 1, PaymentRail.Fiat);
      expect(payment.amount).to.equal(0);
      expect(payment.milestoneId).to.equal(0);
    });
  });

  describe("Authorization Checks", function () {
    it("should allow owner to set arbitrator", async function () {
      await expect(talentContract.connect(owner).setArbitrator(other.address))
        .to.not.be.reverted;

      expect(await talentContract.arbitrator()).to.equal(other.address);
    });

    it("should revert if non-owner tries to set arbitrator", async function () {
      await expect(
        talentContract.connect(employer).setArbitrator(other.address)
      ).to.be.revertedWithCustomError(talentContract, "OwnableUnauthorizedAccount");
    });

    it("should allow owner to set resource economy", async function () {
      const newResourceEconomy = await (await ethers.getContractFactory("ResourceEconomy")).deploy(owner.address);
      await newResourceEconomy.waitForDeployment();

      await expect(talentContract.connect(owner).setResourceEconomy(await newResourceEconomy.getAddress()))
        .to.not.be.reverted;

      expect(await talentContract.resourceEconomy()).to.equal(await newResourceEconomy.getAddress());
    });

    it("should revert if non-owner tries to set resource economy", async function () {
      const newResourceEconomy = await (await ethers.getContractFactory("ResourceEconomy")).deploy(owner.address);
      await newResourceEconomy.waitForDeployment();

      await expect(
        talentContract.connect(employer).setResourceEconomy(await newResourceEconomy.getAddress())
      ).to.be.revertedWithCustomError(talentContract, "OwnableUnauthorizedAccount");
    });

    it("should enforce onlyParty on submitDeliverable", async function () {
      await createDefaultContract();
      await expect(
        talentContract.connect(other).submitDeliverable(CONTRACT_ID, 1, "ipfs://Test")
      ).to.be.revertedWithCustomError(talentContract, "NotParty");
    });

    it("should enforce onlyParty on reviewMilestone", async function () {
      await createDefaultContract();
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://Test");
      await expect(
        talentContract.connect(other).reviewMilestone(CONTRACT_ID, 1, true)
      ).to.be.revertedWithCustomError(talentContract, "NotParty");
    });

    it("should enforce onlyParty on triggerArbitration", async function () {
      await createDefaultContract();
      await expect(
        talentContract.connect(other).triggerArbitration(CONTRACT_ID, "Dispute")
      ).to.be.revertedWithCustomError(talentContract, "NotParty");
    });

    it("should enforce onlyParty on releasePayment", async function () {
      await createDefaultContract();
      await expect(
        talentContract.connect(other).releasePayment(CONTRACT_ID, 1, PaymentRail.Fiat)
      ).to.be.revertedWithCustomError(talentContract, "NotParty");
    });
  });

  describe("Full Workflow Integration", function () {
    it("should handle full contract lifecycle with multiple milestones", async function () {
      const latestTime = await time.latest();
      const milestones = [
        makeMilestone({ deadline: latestTime + 86400, title: "M1", fiatAmount: ethers.parseEther("1"), resourceAmount: 1000 }),
        makeMilestone({ deadline: latestTime + 172800, title: "M2", fiatAmount: ethers.parseEther("2"), resourceAmount: 2000 }),
        makeMilestone({ deadline: latestTime + 259200, title: "M3", fiatAmount: ethers.parseEther("3"), resourceAmount: 3000 }),
      ];
      await createDefaultContract({ milestones, employerStake: 1000, talentStake: 500 });

      // M1: submit -> approve
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://M1");
      await talentContract.connect(employer).reviewMilestone(CONTRACT_ID, 1, true);

      let contractData = await talentContract.getContract(CONTRACT_ID);
      expect(contractData.status).to.equal(ContractStatus.Active);
      expect(contractData.milestoneCount).to.equal(3); // total milestones = 3

      // M2: submit -> reject -> resubmit -> approve
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 2, "ipfs://M2-v1");
      await talentContract.connect(employer).reviewMilestone(CONTRACT_ID, 2, false);
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 2, "ipfs://M2-v2");
      await talentContract.connect(employer).reviewMilestone(CONTRACT_ID, 2, true);

      contractData = await talentContract.getContract(CONTRACT_ID);
      expect(contractData.milestoneCount).to.equal(3);

      // M3: submit -> approve -> contract completed, stakes returned
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 3, "ipfs://M3");

      const employerBalanceBefore = await resourceEconomy.balanceOf(employer.address, ResourceType.GPU_HOUR);
      const talentBalanceBefore = await resourceEconomy.balanceOf(talent.address, ResourceType.GPU_HOUR);

      await expect(talentContract.connect(employer).reviewMilestone(CONTRACT_ID, 3, true))
        .to.emit(talentContract, "ContractStatusChanged")
        .withArgs(CONTRACT_ID, ContractStatus.Active, ContractStatus.Completed);

      contractData = await talentContract.getContract(CONTRACT_ID);
      expect(contractData.status).to.equal(ContractStatus.Completed);
      expect(contractData.milestoneCount).to.equal(3);
      expect(contractData.employerStake).to.equal(0);
      expect(contractData.talentStake).to.equal(0);

      const employerBalanceAfter = await resourceEconomy.balanceOf(employer.address, ResourceType.GPU_HOUR);
      const talentBalanceAfter = await resourceEconomy.balanceOf(talent.address, ResourceType.GPU_HOUR);

      expect(employerBalanceAfter - employerBalanceBefore).to.equal(1000);
      expect(talentBalanceAfter - talentBalanceBefore).to.equal(500);

      // Verify all payments were recorded
      for (let i = 1; i <= 3; i++) {
        const fiat = await talentContract.getPayment(CONTRACT_ID, i, PaymentRail.Fiat);
        const resource = await talentContract.getPayment(CONTRACT_ID, i, PaymentRail.Resource);
        expect(fiat.amount).to.equal(ethers.parseEther(String(i)));
        expect(resource.amount).to.equal(i * 1000);
      }
    });

    it("should handle arbitration workflow", async function () {
      const latestTime = await time.latest();
      const milestones = [makeMilestone({ deadline: latestTime + 86400 })];
      await createDefaultContract({ milestones, employerStake: 10000, talentStake: 5000 });
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://Test");

      await talentContract.connect(employer).triggerArbitration(CONTRACT_ID, "Quality dispute");

      const employerBalanceBefore = await resourceEconomy.balanceOf(employer.address, ResourceType.GPU_HOUR);
      const talentBalanceBefore = await resourceEconomy.balanceOf(talent.address, ResourceType.GPU_HOUR);

      await talentContract.connect(arbitrator).executeArbitration(CONTRACT_ID, 1, 6000, 4000);

      const contractData = await talentContract.getContract(CONTRACT_ID);
      expect(contractData.status).to.equal(ContractStatus.Terminated);
      expect(contractData.employerStake).to.equal(0);
      expect(contractData.talentStake).to.equal(0);

      const employerBalanceAfter = await resourceEconomy.balanceOf(employer.address, ResourceType.GPU_HOUR);
      const talentBalanceAfter = await resourceEconomy.balanceOf(talent.address, ResourceType.GPU_HOUR);

      expect(employerBalanceAfter - employerBalanceBefore).to.equal(9000); // 60% of 15000
      expect(talentBalanceAfter - talentBalanceBefore).to.equal(6000); // 40% of 15000
    });
  });
});
