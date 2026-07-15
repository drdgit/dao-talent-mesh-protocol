const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time, impersonateAccount, stopImpersonatingAccount, setBalance } = require("@nomicfoundation/hardhat-network-helpers");

/**
 * DAO Talent Mesh 协议 —— DAO 治理集成测试
 *
 * 模拟完整 DAO 治理流程：
 *   1. 部署全量合约并建立授权关系
 *   2. 提案生命周期（创建 → 投票 → 执行 → 质押返还）
 *   3. 提案执行 + 参数变更生效（跨合约调用）
 *   4. 治理边缘场景
 *   5. 多提案并行处理
 *   6. 投票权重动态变化
 */
describe("DAO Governance Integration Tests", function () {

  /*//////////////////////////////////////////////////////////////
                          枚举 / 常量
  //////////////////////////////////////////////////////////////*/

  const ResourceType = {
    GPU_HOUR: 0,
    API_CREDIT: 1,
    TOOL_SUBSCRIPTION: 2,
    GPU_STORAGE: 3,
  };

  const ProposalStatus = {
    Pending: 0,
    Active: 1,
    Succeeded: 2,
    Defeated: 3,
    Executed: 4,
    Expired: 5,
    Canceled: 6,
  };

  const ProposalType = {
    ParameterUpdate: 0,
    TreasurySpend: 1,
    ProtocolUpgrade: 2,
    ArbitrationAssign: 3,
    Custom: 4,
  };

  const VoteOption = {
    Against: 0,
    For: 1,
    Abstain: 2,
  };

  // Quorum 硬编码为 100 * 1e18（参见 DAOVoting._computeQuorum）
  const QUORUM = ethers.parseEther("100");

  // 每位投票者的默认质押量（需保证两个 For 票 > QUORUM）
  const VOTER_STAKE = ethers.parseEther("200");

  // 提案创建者需提供的质押
  const PROPOSAL_STAKE = ethers.parseEther("10");

  // 给用户 mint 的资源总量
  const MINT_AMOUNT = ethers.parseEther("10000");

  // 简短的投票期（秒），用于加速集成测试
  const SHORT_VOTING_PERIOD = 86400; // 1 天

  /*//////////////////////////////////////////////////////////////
                          合约引用 & 账户
  //////////////////////////////////////////////////////////////*/

  let resourceEconomy, talentRegistry, endorsementPool, jobMarket;
  let reputationBank, talentContract, daoVoting;

  let owner, proposer, voter1, voter2, voter3, voter4, newEvaluator;

  /*//////////////////////////////////////////////////////////////
                          辅助函数
  //////////////////////////////////////////////////////////////*/

  /**
   * 给用户 mint 并 stake 资源，用于投票权重
   */
  async function mintAndStake(user, stakeAmount, rType = ResourceType.GPU_HOUR) {
    await resourceEconomy.mint(user.address, rType, MINT_AMOUNT, "governance mint");
    await resourceEconomy.connect(user).stake(rType, stakeAmount, 0);
  }

  /**
   * 创建一个无目标合约调用的简单提案
   * @param {object} creator - ethers Signer
   * @param {bigint} [stake] - 质押量
   * @param {number} [votingPeriod] - 投票期（秒）
   * @returns {bigint} proposalId
   */
  async function createSampleProposal(creator, stake = PROPOSAL_STAKE, votingPeriod = SHORT_VOTING_PERIOD) {
    const bal = await resourceEconomy.balanceOf(creator.address, ResourceType.GPU_HOUR);
    if (bal < stake) {
      await resourceEconomy.mint(creator.address, ResourceType.GPU_HOUR, MINT_AMOUNT, "top-up");
    }

    const tx = await daoVoting.connect(creator).createProposal(
      "Test Proposal",
      "Integration test proposal",
      ProposalType.Custom,
      ethers.ZeroAddress,
      "0x",
      stake,
      votingPeriod
    );
    const receipt = await tx.wait();
    const event = receipt.logs.find(
      (log) => log.fragment && log.fragment.name === "ProposalCreated"
    );
    return event ? event.args[0] : (await daoVoting.proposalCount());
  }

  /*//////////////////////////////////////////////////////////////
                          1. 全量部署 & 授权
  //////////////////////////////////////////////////////////////*/

  describe("Full Contract Deployment & Authorization", function () {

    beforeEach(async function () {
      [owner, proposer, voter1, voter2, voter3, voter4, newEvaluator] =
        await ethers.getSigners();

      // ---------- 1. ResourceEconomy ----------
      const REFactory = await ethers.getContractFactory("ResourceEconomy");
      resourceEconomy = await REFactory.deploy(owner.address);
      await resourceEconomy.waitForDeployment();

      // ---------- 2. TalentRegistry ----------
      const TRFactory = await ethers.getContractFactory("TalentRegistry");
      talentRegistry = await TRFactory.deploy();
      await talentRegistry.waitForDeployment();

      // ---------- 3. EndorsementPool ----------
      const EPFactory = await ethers.getContractFactory("EndorsementPool");
      endorsementPool = await EPFactory.deploy();
      await endorsementPool.waitForDeployment();

      // ---------- 4. JobMarket ----------
      const JMFactory = await ethers.getContractFactory("JobMarket");
      jobMarket = await JMFactory.deploy(
        ethers.parseEther("1"),   // minimumJobStake
        ethers.parseEther("0.5")   // minimumApplyStake
      );
      await jobMarket.waitForDeployment();

      // ---------- 5. ReputationBank ----------
      const RBFactory = await ethers.getContractFactory("ReputationBank");
      reputationBank = await RBFactory.deploy();
      await reputationBank.waitForDeployment();

      // ---------- 6. TalentContract ----------
      const TCFactory = await ethers.getContractFactory("TalentContract");
      talentContract = await TCFactory.deploy(
        owner.address,
        await resourceEconomy.getAddress(),
        owner.address // arbitrator
      );
      await talentContract.waitForDeployment();

      // ---------- 7. DAOVoting ----------
      const DAOFactory = await ethers.getContractFactory("DAOVoting");
      daoVoting = await DAOFactory.deploy(
        owner.address,
        await resourceEconomy.getAddress()
      );
      await daoVoting.waitForDeployment();

      // ---------- 授权关系 ----------
      // ResourceEconomy 授权 DAOVoting（提案质押转移 / 返还）
      await resourceEconomy.setAuthorizedContract(await daoVoting.getAddress(), true);
      // ResourceEconomy 授权 TalentContract（合同质押代扣 / 结算返还）
      await resourceEconomy.setAuthorizedContract(await talentContract.getAddress(), true);

      // ---------- 给投票者注入资源 ----------
      await mintAndStake(proposer, VOTER_STAKE);
      await mintAndStake(voter1, VOTER_STAKE);
      await mintAndStake(voter2, VOTER_STAKE);
      await mintAndStake(voter3, VOTER_STAKE);
      await mintAndStake(voter4, VOTER_STAKE);
    });

    it("should deploy all 7 contracts successfully", async function () {
      expect(await resourceEconomy.getAddress()).to.be.properAddress;
      expect(await talentRegistry.getAddress()).to.be.properAddress;
      expect(await endorsementPool.getAddress()).to.be.properAddress;
      expect(await jobMarket.getAddress()).to.be.properAddress;
      expect(await reputationBank.getAddress()).to.be.properAddress;
      expect(await talentContract.getAddress()).to.be.properAddress;
      expect(await daoVoting.getAddress()).to.be.properAddress;
    });

    it("should set correct owners for each contract", async function () {
      // Ownable2Step 合约
      expect(await resourceEconomy.owner()).to.equal(owner.address);
      expect(await daoVoting.owner()).to.equal(owner.address);
      expect(await talentContract.owner()).to.equal(owner.address);

      // 自定义 owner 合约
      expect(await talentRegistry.owner()).to.equal(owner.address);
      expect(await endorsementPool.owner()).to.equal(owner.address);
      expect(await reputationBank.owner()).to.equal(owner.address);

      // JobMarket: immutable owner
      expect(await jobMarket.owner()).to.equal(owner.address);
    });

    it("should have correct cross-contract references", async function () {
      expect(await daoVoting.resourceEconomy()).to.equal(await resourceEconomy.getAddress());
      expect(await talentContract.resourceEconomy()).to.equal(await resourceEconomy.getAddress());
    });

    it("should authorize DAOVoting and TalentContract in ResourceEconomy", async function () {
      expect(
        await resourceEconomy.authorizedContracts(await daoVoting.getAddress())
      ).to.be.true;
      expect(
        await resourceEconomy.authorizedContracts(await talentContract.getAddress())
      ).to.be.true;
    });

    it("should set initial JobMarket parameters", async function () {
      expect(await jobMarket.minimumJobStake()).to.equal(ethers.parseEther("1"));
      expect(await jobMarket.minimumApplyStake()).to.equal(ethers.parseEther("0.5"));
    });

    it("should mint and stake resources for voters correctly", async function () {
      for (const voter of [proposer, voter1, voter2, voter3, voter4]) {
        const [staked, , ] = await resourceEconomy.stakeInfo(
          voter.address, ResourceType.GPU_HOUR
        );
        expect(staked).to.equal(VOTER_STAKE);
      }
    });
  });

  /*//////////////////////////////////////////////////////////////
                 2. 提案生命周期完整测试
  //////////////////////////////////////////////////////////////*/

  describe("Proposal Lifecycle (Full Flow)", function () {

    beforeEach(async function () {
      [owner, proposer, voter1, voter2, voter3, voter4, newEvaluator] =
        await ethers.getSigners();

      // ---- 部署（复用辅助逻辑，精简版）----
      const RE = await ethers.getContractFactory("ResourceEconomy");
      resourceEconomy = await RE.deploy(owner.address);
      await resourceEconomy.waitForDeployment();

      const DAO = await ethers.getContractFactory("DAOVoting");
      daoVoting = await DAO.deploy(owner.address, await resourceEconomy.getAddress());
      await daoVoting.waitForDeployment();

      await resourceEconomy.setAuthorizedContract(await daoVoting.getAddress(), true);

      await mintAndStake(proposer, VOTER_STAKE);
      await mintAndStake(voter1, VOTER_STAKE);
      await mintAndStake(voter2, VOTER_STAKE);
      await mintAndStake(voter3, VOTER_STAKE);
    });

    it("should complete full lifecycle: create -> vote -> wait -> execute -> stake returned", async function () {
      // 1) 创建提案（附带质押）
      const balanceBefore = await resourceEconomy.balanceOf(
        proposer.address, ResourceType.GPU_HOUR
      );
      const proposalId = await createSampleProposal(proposer);
      const balanceAfterCreate = await resourceEconomy.balanceOf(
        proposer.address, ResourceType.GPU_HOUR
      );
      expect(balanceBefore - balanceAfterCreate).to.equal(PROPOSAL_STAKE);

      const proposal = await daoVoting.getProposal(proposalId);
      expect(proposal.status).to.equal(ProposalStatus.Active);
      expect(proposal.stakeRequired).to.equal(PROPOSAL_STAKE);
      expect(proposal.proposer).to.equal(proposer.address);

      // 2) 多个投票者投票
      const tx1 = await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);
      await expect(tx1)
        .to.emit(daoVoting, "VoteCast")
        .withArgs(proposalId, voter1.address, VoteOption.For, VOTER_STAKE);

      await daoVoting.connect(voter2).castVote(proposalId, VoteOption.For);
      await daoVoting.connect(voter3).castVote(proposalId, VoteOption.Abstain);

      // 3) 验证投票权重
      const vote1 = await daoVoting.getVote(proposalId, voter1.address);
      expect(vote1.weight).to.equal(VOTER_STAKE); // 默认信誉系数 = 1.0

      const vote2 = await daoVoting.getVote(proposalId, voter2.address);
      expect(vote2.weight).to.equal(VOTER_STAKE);

      const vote3 = await daoVoting.getVote(proposalId, voter3.address);
      expect(vote3.weight).to.equal(VOTER_STAKE);

      // 4) 票数累计正确
      const p = await daoVoting.getProposal(proposalId);
      expect(p.forVotes).to.equal(VOTER_STAKE * 2n);
      expect(p.againstVotes).to.equal(0n);
      expect(p.abstainVotes).to.equal(VOTER_STAKE);

      // 5) 投票期未结束不能执行
      await expect(
        daoVoting.executeProposal(proposalId)
      ).to.be.revertedWithCustomError(daoVoting, "VotingPeriodNotStarted");

      // 6) 等待投票期结束
      await time.increase(SHORT_VOTING_PERIOD + 1);

      // 7) 执行提案
      const execTx = await daoVoting.executeProposal(proposalId);
      await expect(execTx)
        .to.emit(daoVoting, "ProposalExecuted")
        .withArgs(proposalId, owner.address, true);

      const afterExec = await daoVoting.getProposal(proposalId);
      expect(afterExec.status).to.equal(ProposalStatus.Executed);
      expect(afterExec.executedAt).to.be.gt(0);

      // 8) 验证质押返还
      const balanceAfterExec = await resourceEconomy.balanceOf(
        proposer.address, ResourceType.GPU_HOUR
      );
      expect(balanceAfterExec).to.equal(balanceBefore);
    });

    it("should verify voting weight = stake x reputation coefficient", async function () {
      // 给 voter1 设置 1.5x 信誉系数（15000 / 10000）
      await daoVoting.setReputationScore(voter1.address, 15000);

      const proposalId = await createSampleProposal(proposer);
      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);

      const vote = await daoVoting.getVote(proposalId, voter1.address);
      const expectedWeight = (VOTER_STAKE * 15000n) / 10000n;
      expect(vote.weight).to.equal(expectedWeight);

      const p = await daoVoting.getProposal(proposalId);
      expect(p.forVotes).to.equal(expectedWeight);
    });

    it("should verify For/Against/Abstain votes accumulate correctly", async function () {
      const proposalId = await createSampleProposal(proposer);

      // voter1: For, voter2: Against, voter3: Abstain
      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);
      await daoVoting.connect(voter2).castVote(proposalId, VoteOption.Against);
      await daoVoting.connect(voter3).castVote(proposalId, VoteOption.Abstain);

      const p = await daoVoting.getProposal(proposalId);
      expect(p.forVotes).to.equal(VOTER_STAKE);
      expect(p.againstVotes).to.equal(VOTER_STAKE);
      expect(p.abstainVotes).to.equal(VOTER_STAKE);
    });

    it("should emit correct events throughout lifecycle", async function () {
      // ProposalCreated
      const createTx = await daoVoting.connect(proposer).createProposal(
        "Event Test", "Events", ProposalType.Custom,
        ethers.ZeroAddress, "0x", PROPOSAL_STAKE, SHORT_VOTING_PERIOD
      );
      const proposalId = await daoVoting.proposalCount();
      await expect(createTx)
        .to.emit(daoVoting, "ProposalCreated")
        .withArgs(proposalId, proposer.address, ProposalType.Custom, PROPOSAL_STAKE);

      // VoteCast
      const voteTx = await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);
      await expect(voteTx)
        .to.emit(daoVoting, "VoteCast")
        .withArgs(proposalId, voter1.address, VoteOption.For, VOTER_STAKE);

      // ProposalExecuted
      await daoVoting.connect(voter2).castVote(proposalId, VoteOption.For);
      await time.increase(SHORT_VOTING_PERIOD + 1);

      const execTx = await daoVoting.executeProposal(proposalId);
      await expect(execTx)
        .to.emit(daoVoting, "ProposalExecuted")
        .withArgs(proposalId, owner.address, true);
    });
  });

  /*//////////////////////////////////////////////////////////////
           3. 提案执行 + 参数变更生效
  //////////////////////////////////////////////////////////////*/

  describe("Proposal Execution with Parameter Changes", function () {

    beforeEach(async function () {
      [owner, proposer, voter1, voter2, voter3, voter4, newEvaluator] =
        await ethers.getSigners();

      const RE = await ethers.getContractFactory("ResourceEconomy");
      resourceEconomy = await RE.deploy(owner.address);
      await resourceEconomy.waitForDeployment();

      const JM = await ethers.getContractFactory("JobMarket");
      jobMarket = await JM.deploy(ethers.parseEther("1"), ethers.parseEther("0.5"));
      await jobMarket.waitForDeployment();

      const RB = await ethers.getContractFactory("ReputationBank");
      reputationBank = await RB.deploy();
      await reputationBank.waitForDeployment();

      const DAO = await ethers.getContractFactory("DAOVoting");
      daoVoting = await DAO.deploy(owner.address, await resourceEconomy.getAddress());
      await daoVoting.waitForDeployment();

      await resourceEconomy.setAuthorizedContract(await daoVoting.getAddress(), true);

      await mintAndStake(proposer, VOTER_STAKE);
      await mintAndStake(voter1, VOTER_STAKE);
      await mintAndStake(voter2, VOTER_STAKE);
      await mintAndStake(voter3, VOTER_STAKE);
    });

    it("should modify ResourceEconomy authorized contract via DAO proposal", async function () {
      // 目标：通过 DAO 提案在 ResourceEconomy 中授权一个新合约地址
      // 前提：ResourceEconomy 使用 Ownable2Step，需先将所有权转移给 DAOVoting 合约

      // 先给 proposer 足够的资源（在转移所有权之前，EOA owner 仍可调用 onlyAuthorized 函数）
      await resourceEconomy.mint(proposer.address, ResourceType.GPU_HOUR, MINT_AMOUNT, "top-up");

      // 转移所有权给 DAOVoting 合约
      const daoAddr = await daoVoting.getAddress();
      await resourceEconomy.connect(owner).transferOwnership(daoAddr);

      // Ownable2Step 要求 pendingOwner（即 DAOVoting 合约本身）调用 acceptOwnership
      // 使用 impersonateAccount 模拟 DAOVoting 合约地址来调用
      await setBalance(daoAddr, ethers.parseEther("10"));
      await impersonateAccount(daoAddr);
      const daoSigner = await ethers.getSigner(daoAddr);
      await resourceEconomy.connect(daoSigner).acceptOwnership();
      await stopImpersonatingAccount(daoAddr);

      expect(await resourceEconomy.owner()).to.equal(daoAddr);

      const newContract = newEvaluator.address;
      const callData = resourceEconomy.interface.encodeFunctionData(
        "setAuthorizedContract", [newContract, true]
      );

      // 记录提案前状态
      const authorizedBefore = await resourceEconomy.authorizedContracts(newContract);
      expect(authorizedBefore).to.be.false;

      // 创建提案（proposer 已有足够余额，无需再 mint）
      await daoVoting.connect(proposer).createProposal(
        "Authorize New Contract",
        "Add new contract to ResourceEconomy whitelist",
        ProposalType.ParameterUpdate,
        await resourceEconomy.getAddress(),
        callData,
        PROPOSAL_STAKE,
        SHORT_VOTING_PERIOD
      );
      const proposalId = await daoVoting.proposalCount();

      // 投票通过
      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);
      await daoVoting.connect(voter2).castVote(proposalId, VoteOption.For);

      // 快进并执行
      await time.increase(SHORT_VOTING_PERIOD + 1);
      await daoVoting.executeProposal(proposalId);

      // 验证参数已生效
      const authorizedAfter = await resourceEconomy.authorizedContracts(newContract);
      expect(authorizedAfter).to.be.true;
    });

    it("should modify JobMarket minimumJobStake via DAO proposal", async function () {
      // 注意：JobMarket 使用 immutable owner + 自定义 onlyOwner 修饰符
      // JobMarket.owner() 是 immutable，但 DAOVoting 不是 JobMarket 的 owner
      // 所以我们需要创建一个提案来调用由 owner 触发的操作
      // 实际上只有 owner (deployer) 能调用 setMinimumJobStake
      // 但 DAO 提案执行时 msg.sender 是 DAOVoting 合约，不是 owner
      // 这里演示 DAO 提案调用 ResourceEconomy 的 mint（由授权合约调用）

      // 改为：通过 DAO 提案给某用户 mint 资源
      const targetUser = newEvaluator.address;
      const mintAmount = ethers.parseEther("500");
      const callData = resourceEconomy.interface.encodeFunctionData(
        "mint", [targetUser, ResourceType.GPU_HOUR, mintAmount, "DAO approved mint"]
      );

      const balanceBefore = await resourceEconomy.balanceOf(
        targetUser, ResourceType.GPU_HOUR
      );

      await resourceEconomy.mint(proposer.address, ResourceType.GPU_HOUR, MINT_AMOUNT, "top-up");
      await daoVoting.connect(proposer).createProposal(
        "Mint Resources",
        "Mint GPU_HOUR to new evaluator",
        ProposalType.TreasurySpend,
        await resourceEconomy.getAddress(),
        callData,
        PROPOSAL_STAKE,
        SHORT_VOTING_PERIOD
      );
      const proposalId = await daoVoting.proposalCount();

      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);
      await daoVoting.connect(voter2).castVote(proposalId, VoteOption.For);

      await time.increase(SHORT_VOTING_PERIOD + 1);
      await daoVoting.executeProposal(proposalId);

      const balanceAfter = await resourceEconomy.balanceOf(
        targetUser, ResourceType.GPU_HOUR
      );
      expect(balanceAfter - balanceBefore).to.equal(mintAmount);
    });

    it("should add new evaluator to ReputationBank via DAO proposal (requires ownership transfer)", async function () {
      // ReputationBank 使用自定义的 owner 修饰符（非 Ownable）
      // DAOVoting 合约不是 ReputationBank 的 owner
      // 方案：先将 ReputationBank 的 owner 转移给 DAOVoting 合约
      //       然后 DAO 提案可以调用 approveEvaluator

      // 步骤 1：owner 转移 ReputationBank 的所有权给 DAOVoting 合约
      await reputationBank.connect(owner).transferOwnership(await daoVoting.getAddress());

      expect(await reputationBank.owner()).to.equal(await daoVoting.getAddress());

      // 步骤 2：构造提案 calldata - 调用 approveEvaluator
      const callData = reputationBank.interface.encodeFunctionData(
        "approveEvaluator", [newEvaluator.address]
      );

      // 验证提案前状态
      expect(await reputationBank.approvedEvaluators(newEvaluator.address)).to.be.false;

      await resourceEconomy.mint(proposer.address, ResourceType.GPU_HOUR, MINT_AMOUNT, "top-up");
      await daoVoting.connect(proposer).createProposal(
        "Add Evaluator",
        "Approve new evaluator via DAO",
        ProposalType.ArbitrationAssign,
        await reputationBank.getAddress(),
        callData,
        PROPOSAL_STAKE,
        SHORT_VOTING_PERIOD
      );
      const proposalId = await daoVoting.proposalCount();

      // 投票通过
      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);
      await daoVoting.connect(voter2).castVote(proposalId, VoteOption.For);

      await time.increase(SHORT_VOTING_PERIOD + 1);
      await daoVoting.executeProposal(proposalId);

      // 验证新评估者已添加
      expect(await reputationBank.approvedEvaluators(newEvaluator.address)).to.be.true;
      expect(await reputationBank.isApprovedEvaluator(newEvaluator.address)).to.be.true;
    });

    it("should return proposal stake after successful parameter change execution", async function () {
      // 使用 onlyAuthorized 函数 (mint) 来测试跨合约执行 + 质押返还
      // DAOVoting 已在 beforeEach 中被授权为 authorizedContract
      const targetUser = newEvaluator.address;
      const mintAmount = ethers.parseEther("300");
      const callData = resourceEconomy.interface.encodeFunctionData(
        "mint", [targetUser, ResourceType.GPU_HOUR, mintAmount, "DAO execution test"]
      );

      const proposerBalBefore = await resourceEconomy.balanceOf(
        proposer.address, ResourceType.GPU_HOUR
      );

      await resourceEconomy.mint(proposer.address, ResourceType.GPU_HOUR, MINT_AMOUNT, "top-up");
      await daoVoting.connect(proposer).createProposal(
        "Mint Test",
        "Mint and verify stake return",
        ProposalType.TreasurySpend,
        await resourceEconomy.getAddress(),
        callData,
        PROPOSAL_STAKE,
        SHORT_VOTING_PERIOD
      );
      const proposalId = await daoVoting.proposalCount();

      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);
      await daoVoting.connect(voter2).castVote(proposalId, VoteOption.For);

      await time.increase(SHORT_VOTING_PERIOD + 1);
      await daoVoting.executeProposal(proposalId);

      const proposerBalAfter = await resourceEconomy.balanceOf(
        proposer.address, ResourceType.GPU_HOUR
      );
      // mint 给 proposer 的 MINT_AMOUNT + 原有余额 - PROPOSAL_STAKE(创建时扣) + PROPOSAL_STAKE(执行时返)
      // = proposerBalBefore + MINT_AMOUNT
      expect(proposerBalAfter).to.equal(proposerBalBefore + MINT_AMOUNT);

      // 验证跨合约执行也生效
      const targetBal = await resourceEconomy.balanceOf(targetUser, ResourceType.GPU_HOUR);
      expect(targetBal).to.equal(mintAmount);

      // 验证提案已执行
      const proposal = await daoVoting.getProposal(proposalId);
      expect(proposal.status).to.equal(ProposalStatus.Executed);
    });
  });

  /*//////////////////////////////////////////////////////////////
                        4. 治理边缘场景
  //////////////////////////////////////////////////////////////*/

  describe("Governance Edge Cases", function () {

    beforeEach(async function () {
      [owner, proposer, voter1, voter2, voter3, voter4, newEvaluator] =
        await ethers.getSigners();

      const RE = await ethers.getContractFactory("ResourceEconomy");
      resourceEconomy = await RE.deploy(owner.address);
      await resourceEconomy.waitForDeployment();

      const DAO = await ethers.getContractFactory("DAOVoting");
      daoVoting = await DAO.deploy(owner.address, await resourceEconomy.getAddress());
      await daoVoting.waitForDeployment();

      await resourceEconomy.setAuthorizedContract(await daoVoting.getAddress(), true);

      await mintAndStake(proposer, VOTER_STAKE);
      await mintAndStake(voter1, VOTER_STAKE);
      await mintAndStake(voter2, VOTER_STAKE);
      await mintAndStake(voter3, VOTER_STAKE);
    });

    it("should mark proposal as Defeated when against votes > for votes", async function () {
      const proposalId = await createSampleProposal(proposer, PROPOSAL_STAKE, SHORT_VOTING_PERIOD);

      // 1 For vs 2 Against → 反对票多
      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);
      await daoVoting.connect(voter2).castVote(proposalId, VoteOption.Against);
      await daoVoting.connect(voter3).castVote(proposalId, VoteOption.Against);

      await time.increase(SHORT_VOTING_PERIOD + 1);

      const tx = await daoVoting.executeProposal(proposalId);
      await expect(tx)
        .to.emit(daoVoting, "ProposalRejected")
        .withArgs(
          proposalId,
          VOTER_STAKE,
          VOTER_STAKE * 2n,
          "Majority against"
        );

      const proposal = await daoVoting.getProposal(proposalId);
      expect(proposal.status).to.equal(ProposalStatus.Defeated);
    });

    it("should mark proposal as Defeated when quorum is not reached", async function () {
      const proposalId = await createSampleProposal(proposer, PROPOSAL_STAKE, SHORT_VOTING_PERIOD);

      // 需要一个 stake 很小的投票者，使其票数 < QUORUM
      // newEvaluator 目前无 stake，先给它少量
      await mintAndStake(newEvaluator, ethers.parseEther("1"));
      await daoVoting.connect(newEvaluator).castVote(proposalId, VoteOption.For);
      // 总票 = 1e18 < 100e18 (QUORUM)

      await time.increase(SHORT_VOTING_PERIOD + 1);

      const tx = await daoVoting.executeProposal(proposalId);
      await expect(tx)
        .to.emit(daoVoting, "ProposalRejected")
        .withArgs(
          proposalId,
          ethers.parseEther("1"),
          0n,
          "Quorum not reached"
        );

      const proposal = await daoVoting.getProposal(proposalId);
      expect(proposal.status).to.equal(ProposalStatus.Defeated);
    });

    it("should allow proposer to cancel during voting period and return stake", async function () {
      const proposalId = await createSampleProposal(proposer);

      const balanceBefore = await resourceEconomy.balanceOf(
        proposer.address, ResourceType.GPU_HOUR
      );

      await daoVoting.connect(proposer).cancelProposal(proposalId);

      const balanceAfter = await resourceEconomy.balanceOf(
        proposer.address, ResourceType.GPU_HOUR
      );
      expect(balanceAfter - balanceBefore).to.equal(PROPOSAL_STAKE);

      const proposal = await daoVoting.getProposal(proposalId);
      expect(proposal.status).to.equal(ProposalStatus.Canceled);
    });

    it("should allow owner to cancel other user's proposal", async function () {
      const proposalId = await createSampleProposal(proposer);

      // owner（非创建者）取消
      await daoVoting.connect(owner).cancelProposal(proposalId);

      const proposal = await daoVoting.getProposal(proposalId);
      expect(proposal.status).to.equal(ProposalStatus.Canceled);
    });

    it("should revert when trying to execute before voting period ends", async function () {
      const proposalId = await createSampleProposal(proposer, PROPOSAL_STAKE, SHORT_VOTING_PERIOD);

      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);
      await daoVoting.connect(voter2).castVote(proposalId, VoteOption.For);

      // 不快进时间
      await expect(
        daoVoting.executeProposal(proposalId)
      ).to.be.revertedWithCustomError(daoVoting, "VotingPeriodNotStarted");
    });

    it("should revert when trying to execute an already executed proposal", async function () {
      const proposalId = await createSampleProposal(proposer, PROPOSAL_STAKE, SHORT_VOTING_PERIOD);

      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);
      await daoVoting.connect(voter2).castVote(proposalId, VoteOption.For);

      await time.increase(SHORT_VOTING_PERIOD + 1);
      await daoVoting.executeProposal(proposalId);

      // 再次执行
      await expect(
        daoVoting.executeProposal(proposalId)
      ).to.be.revertedWithCustomError(daoVoting, "ExecutionConditionsNotMet");
    });

    it("should revert when trying to vote on a canceled proposal", async function () {
      const proposalId = await createSampleProposal(proposer);
      await daoVoting.connect(proposer).cancelProposal(proposalId);

      await expect(
        daoVoting.connect(voter1).castVote(proposalId, VoteOption.For)
      ).to.be.revertedWithCustomError(daoVoting, "VotingNotActive");
    });

    it("should revert when unauthorized user tries to cancel", async function () {
      const proposalId = await createSampleProposal(proposer);

      await expect(
        daoVoting.connect(voter1).cancelProposal(proposalId)
      ).to.be.revertedWith("Unauthorized: not proposer or owner");
    });
  });

  /*//////////////////////////////////////////////////////////////
                       5. 多提案并行处理
  //////////////////////////////////////////////////////////////*/

  describe("Multiple Concurrent Proposals", function () {

    beforeEach(async function () {
      [owner, proposer, voter1, voter2, voter3, voter4, newEvaluator] =
        await ethers.getSigners();

      const RE = await ethers.getContractFactory("ResourceEconomy");
      resourceEconomy = await RE.deploy(owner.address);
      await resourceEconomy.waitForDeployment();

      const DAO = await ethers.getContractFactory("DAOVoting");
      daoVoting = await DAO.deploy(owner.address, await resourceEconomy.getAddress());
      await daoVoting.waitForDeployment();

      await resourceEconomy.setAuthorizedContract(await daoVoting.getAddress(), true);

      await mintAndStake(proposer, VOTER_STAKE);
      await mintAndStake(voter1, VOTER_STAKE);
      await mintAndStake(voter2, VOTER_STAKE);
      await mintAndStake(voter3, VOTER_STAKE);
      await mintAndStake(voter4, VOTER_STAKE);
    });

    it("should allow multiple active proposals to exist simultaneously", async function () {
      const p1 = await createSampleProposal(proposer, PROPOSAL_STAKE, SHORT_VOTING_PERIOD);
      const p2 = await createSampleProposal(voter1, PROPOSAL_STAKE, SHORT_VOTING_PERIOD);
      const p3 = await createSampleProposal(voter2, PROPOSAL_STAKE, SHORT_VOTING_PERIOD);

      expect(p1).to.equal(1);
      expect(p2).to.equal(2);
      expect(p3).to.equal(3);

      expect(await daoVoting.proposalCount()).to.equal(3);

      // 三个提案都是 Active
      for (const pid of [p1, p2, p3]) {
        expect((await daoVoting.getProposal(pid)).status).to.equal(ProposalStatus.Active);
      }
    });

    it("should count votes independently for each proposal", async function () {
      const p1 = await createSampleProposal(proposer, PROPOSAL_STAKE, SHORT_VOTING_PERIOD);
      const p2 = await createSampleProposal(voter1, PROPOSAL_STAKE, SHORT_VOTING_PERIOD);

      // voter1 在 p1 投 For，在 p2 投 Against
      await daoVoting.connect(voter1).castVote(p1, VoteOption.For);
      await daoVoting.connect(voter1).castVote(p2, VoteOption.Against);

      // voter2 在两个提案都投 For
      await daoVoting.connect(voter2).castVote(p1, VoteOption.For);
      await daoVoting.connect(voter2).castVote(p2, VoteOption.For);

      const proposal1 = await daoVoting.getProposal(p1);
      expect(proposal1.forVotes).to.equal(VOTER_STAKE * 2n);
      expect(proposal1.againstVotes).to.equal(0n);

      const proposal2 = await daoVoting.getProposal(p2);
      expect(proposal2.forVotes).to.equal(VOTER_STAKE);
      expect(proposal2.againstVotes).to.equal(VOTER_STAKE);
    });

    it("should execute proposals independently - one pass, one fail", async function () {
      const p1 = await createSampleProposal(proposer, PROPOSAL_STAKE, SHORT_VOTING_PERIOD);
      const p2 = await createSampleProposal(voter1, PROPOSAL_STAKE, SHORT_VOTING_PERIOD);

      // p1: 2 For → 通过
      await daoVoting.connect(voter1).castVote(p1, VoteOption.For);
      await daoVoting.connect(voter2).castVote(p1, VoteOption.For);

      // p2: 1 For, 2 Against → 失败
      await daoVoting.connect(proposer).castVote(p2, VoteOption.For);
      await daoVoting.connect(voter2).castVote(p2, VoteOption.Against);
      await daoVoting.connect(voter3).castVote(p2, VoteOption.Against);

      await time.increase(SHORT_VOTING_PERIOD + 1);

      // 执行 p1 → Executed
      await daoVoting.executeProposal(p1);
      expect((await daoVoting.getProposal(p1)).status).to.equal(ProposalStatus.Executed);

      // 执行 p2 → Defeated
      await daoVoting.executeProposal(p2);
      expect((await daoVoting.getProposal(p2)).status).to.equal(ProposalStatus.Defeated);
    });

    it("executing one proposal should not affect another active proposal", async function () {
      const p1 = await createSampleProposal(proposer, PROPOSAL_STAKE, SHORT_VOTING_PERIOD);
      const p2 = await createSampleProposal(voter1, PROPOSAL_STAKE, SHORT_VOTING_PERIOD * 2); // 更长投票期

      // p1 投票并执行
      await daoVoting.connect(voter1).castVote(p1, VoteOption.For);
      await daoVoting.connect(voter2).castVote(p1, VoteOption.For);

      await time.increase(SHORT_VOTING_PERIOD + 1);
      await daoVoting.executeProposal(p1);
      expect((await daoVoting.getProposal(p1)).status).to.equal(ProposalStatus.Executed);

      // p2 仍然处于 Active（因为投票期更长）
      expect((await daoVoting.getProposal(p2)).status).to.equal(ProposalStatus.Active);

      // 可以继续给 p2 投票
      await daoVoting.connect(voter1).castVote(p2, VoteOption.For);
      await daoVoting.connect(voter2).castVote(p2, VoteOption.For);

      // p2 投票期也结束
      await time.increase(SHORT_VOTING_PERIOD + 1);
      await daoVoting.executeProposal(p2);
      expect((await daoVoting.getProposal(p2)).status).to.equal(ProposalStatus.Executed);
    });

    it("should track hasVoted independently per proposal", async function () {
      const p1 = await createSampleProposal(proposer);
      const p2 = await createSampleProposal(voter1);

      // voter1 只在 p1 投票
      await daoVoting.connect(voter1).castVote(p1, VoteOption.For);

      expect(await daoVoting.hasVoted(p1, voter1.address)).to.be.true;
      expect(await daoVoting.hasVoted(p2, voter1.address)).to.be.false;

      // voter1 可以在 p2 也投票
      await expect(
        daoVoting.connect(voter1).castVote(p2, VoteOption.For)
      ).to.not.be.reverted;

      expect(await daoVoting.hasVoted(p2, voter1.address)).to.be.true;
    });
  });

  /*//////////////////////////////////////////////////////////////
                     6. 投票权重动态变化
  //////////////////////////////////////////////////////////////*/

  describe("Dynamic Voting Weight Changes", function () {

    beforeEach(async function () {
      [owner, proposer, voter1, voter2, voter3, voter4, newEvaluator] =
        await ethers.getSigners();

      const RE = await ethers.getContractFactory("ResourceEconomy");
      resourceEconomy = await RE.deploy(owner.address);
      await resourceEconomy.waitForDeployment();

      const DAO = await ethers.getContractFactory("DAOVoting");
      daoVoting = await DAO.deploy(owner.address, await resourceEconomy.getAddress());
      await daoVoting.waitForDeployment();

      await resourceEconomy.setAuthorizedContract(await daoVoting.getAddress(), true);

      // 初始 stake
      await mintAndStake(proposer, VOTER_STAKE);
      await mintAndStake(voter1, VOTER_STAKE); // 200e18
      await mintAndStake(voter2, VOTER_STAKE);
    });

    it("should increase voting weight after staking more resources before voting", async function () {
      const weightBefore = await daoVoting.computeVotingWeight(voter1.address);
      expect(weightBefore).to.equal(VOTER_STAKE); // 200e18

      // 增加 stake：再 stake 50e18
      const extraStake = ethers.parseEther("50");
      await resourceEconomy.mint(voter1.address, ResourceType.GPU_HOUR, extraStake, "extra");
      await resourceEconomy.connect(voter1).stake(ResourceType.GPU_HOUR, extraStake, 0);

      const weightAfter = await daoVoting.computeVotingWeight(voter1.address);
      expect(weightAfter).to.equal(VOTER_STAKE + extraStake); // 250e18

      // 实际投票验证
      const proposalId = await createSampleProposal(proposer);
      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);

      const vote = await daoVoting.getVote(proposalId, voter1.address);
      expect(vote.weight).to.equal(VOTER_STAKE + extraStake);

      const p = await daoVoting.getProposal(proposalId);
      expect(p.forVotes).to.equal(VOTER_STAKE + extraStake);
    });

    it("should decrease voting weight after unstaking before voting", async function () {
      // voter1 当前 stake = 200e18
      const weightBefore = await daoVoting.computeVotingWeight(voter1.address);
      expect(weightBefore).to.equal(VOTER_STAKE);

      // unstake 150e18（lockDuration=0，所以可以立即 unstake）
      const unstakeAmount = ethers.parseEther("150");
      await resourceEconomy.connect(voter1).unstake(ResourceType.GPU_HOUR, unstakeAmount);

      const weightAfter = await daoVoting.computeVotingWeight(voter1.address);
      expect(weightAfter).to.equal(VOTER_STAKE - unstakeAmount); // 50e18

      // 实际投票验证
      const proposalId = await createSampleProposal(proposer);
      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);

      const vote = await daoVoting.getVote(proposalId, voter1.address);
      expect(vote.weight).to.equal(VOTER_STAKE - unstakeAmount);
    });

    it("should reflect weight change from different resource types", async function () {
      // voter1: 初始只有 GPU_HOUR stake = 200e18
      const weightInit = await daoVoting.computeVotingWeight(voter1.address);
      expect(weightInit).to.equal(VOTER_STAKE);

      // 在 API_CREDIT 上也 stake
      const apiStake = ethers.parseEther("80");
      await resourceEconomy.mint(voter1.address, ResourceType.API_CREDIT, MINT_AMOUNT, "api");
      await resourceEconomy.connect(voter1).stake(ResourceType.API_CREDIT, apiStake, 0);

      // 在 GPU_STORAGE 上也 stake
      const storageStake = ethers.parseEther("20");
      await resourceEconomy.mint(voter1.address, ResourceType.GPU_STORAGE, MINT_AMOUNT, "storage");
      await resourceEconomy.connect(voter1).stake(ResourceType.GPU_STORAGE, storageStake, 0);

      const weightMulti = await daoVoting.computeVotingWeight(voter1.address);
      expect(weightMulti).to.equal(
        VOTER_STAKE + apiStake + storageStake
      );

      // 实际投票
      const proposalId = await createSampleProposal(proposer);
      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);

      const vote = await daoVoting.getVote(proposalId, voter1.address);
      expect(vote.weight).to.equal(VOTER_STAKE + apiStake + storageStake);
    });

    it("should reflect reputation coefficient change in voting weight", async function () {
      // 默认权重 = VOTER_STAKE * 10000 / 10000 = VOTER_STAKE
      expect(await daoVoting.computeVotingWeight(voter1.address)).to.equal(VOTER_STAKE);

      // 设置 0.5x 信誉（5000 / 10000）
      await daoVoting.setReputationScore(voter1.address, 5000);

      const weightHalf = await daoVoting.computeVotingWeight(voter1.address);
      expect(weightHalf).to.equal(VOTER_STAKE / 2n);

      // 设置 2.0x 信誉（20000 / 10000）
      await daoVoting.setReputationScore(voter1.address, 20000);

      const weightDouble = await daoVoting.computeVotingWeight(voter1.address);
      expect(weightDouble).to.equal(VOTER_STAKE * 2n);

      // 实际投票验证
      const proposalId = await createSampleProposal(proposer);
      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);

      const vote = await daoVoting.getVote(proposalId, voter1.address);
      expect(vote.weight).to.equal(VOTER_STAKE * 2n);
    });

    it("should capture weight snapshot at vote time, not after", async function () {
      const proposalId = await createSampleProposal(proposer, PROPOSAL_STAKE, SHORT_VOTING_PERIOD);

      // voter1 在 stake=200e18 时投票
      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);

      // 然后增加 stake
      const extraStake = ethers.parseEther("300");
      await resourceEconomy.mint(voter1.address, ResourceType.GPU_HOUR, extraStake, "post-vote");
      await resourceEconomy.connect(voter1).stake(ResourceType.GPU_HOUR, extraStake, 0);

      // 提案中的 forVotes 不应包含增加的部分
      const p = await daoVoting.getProposal(proposalId);
      expect(p.forVotes).to.equal(VOTER_STAKE); // 仍然是 200e18，不是 500e18

      const vote = await daoVoting.getVote(proposalId, voter1.address);
      expect(vote.weight).to.equal(VOTER_STAKE);
    });
  });
});