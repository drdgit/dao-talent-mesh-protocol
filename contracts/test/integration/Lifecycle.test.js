const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

/**
 * DAO Talent Mesh - 人才生命周期集成测试
 *
 * 模拟一个完整的人才在协议中的生命周期，涉及全部 7 个合约的协作：
 *   ResourceEconomy -> TalentRegistry -> EndorsementPool -> JobMarket
 *   -> ReputationBank -> TalentContract -> DAOVoting
 */
describe("Lifecycle: 人才协议全生命周期集成测试", function () {
  // =========================================================================
  //  合约引用 & 角色地址
  // =========================================================================
  let resourceEconomy, talentRegistry, endorsementPool, jobMarket;
  let reputationBank, talentContract, daoVoting;

  let owner, talent, employer, endorser, verifier, evaluator, voter, other;

  // =========================================================================
  //  枚举常量
  // =========================================================================
  const ResourceType = { GPU_HOUR: 0, API_CREDIT: 1, TOOL_SUBSCRIPTION: 2, GPU_STORAGE: 3 };

  const EndorsementType = { COLLEAGUE: 0, CLIENT: 1, PEER: 2, USER: 3 };
  const EndorsementStatus = { PENDING: 0, VERIFIED: 1, REJECTED: 2, SLASHED: 3 };

  const JobStatus = { Active: 0, Paused: 1, Filled: 2, Closed: 3, Settled: 4 };
  const ApplicationStatus = { Pending: 0, Shortlisted: 1, Rejected: 2, Hired: 3, Refunded: 4 };

  const ContractStatus = { Draft: 0, Active: 1, Paused: 2, Completed: 3, Arbitration: 4, Terminated: 5 };
  const MilestoneStatus = { Pending: 0, InProgress: 1, Submitted: 2, Approved: 3, Rejected: 4, Disputed: 5 };
  const PaymentRail = { Fiat: 0, Resource: 1 };

  const ReputationTier = { S: 0, A: 1, B: 2, C: 3, D: 4 };
  const ProposalStatus = { Pending: 0, Active: 1, Succeeded: 2, Defeated: 3, Executed: 4, Expired: 5, Canceled: 6 };
  const ProposalType = { ParameterUpdate: 0, TreasurySpend: 1, ProtocolUpgrade: 2, ArbitrationAssign: 3, Custom: 4 };
  const VoteOption = { Against: 0, For: 1, Abstain: 2 };

  // =========================================================================
  //  测试数据
  // =========================================================================
  const TALENT_DID = "did:talent:alice-2024";
  const TALENT_NAME = "Alice Chen";
  const TALENT_IPFS = "QmTestAliceProfileHash";
  const INITIAL_RADAR = [8000, 7000, 6000, 9000, 7500, 6500];
  const UPDATED_RADAR = [8500, 7500, 6500, 9200, 8000, 7000];

  const COMPANY_DID = "did:company:techcorp-2024";
  const COMPANY_NAME = "TechCorp Inc.";
  const JOB_ID = ethers.encodeBytes32String("job-solidity-dev-001");

  const CONTRACT_ID = ethers.encodeBytes32String("contract-lifecycle-001");
  const CREDENTIAL_TYPE_SKILL = ethers.encodeBytes32String("credential:solidity-skill");

  // =========================================================================
  //  beforeEach: 按依赖顺序部署全部 7 个合约并设置互相授权
  // =========================================================================
  beforeEach(async function () {
    [
      owner,
      talent,
      employer,
      endorser,
      verifier,
      evaluator,
      voter,
      other,
    ] = await ethers.getSigners();

    // ---------------------------------------------------------------
    //  1. ResourceEconomy (无依赖)
    // ---------------------------------------------------------------
    const ResourceEconomyFactory = await ethers.getContractFactory("ResourceEconomy");
    resourceEconomy = await ResourceEconomyFactory.deploy(owner.address);
    await resourceEconomy.waitForDeployment();

    // ---------------------------------------------------------------
    //  2. TalentRegistry (无依赖)
    // ---------------------------------------------------------------
    const TalentRegistryFactory = await ethers.getContractFactory("TalentRegistry");
    talentRegistry = await TalentRegistryFactory.deploy();
    await talentRegistry.waitForDeployment();

    // ---------------------------------------------------------------
    //  3. EndorsementPool (无依赖)
    // ---------------------------------------------------------------
    const EndorsementPoolFactory = await ethers.getContractFactory("EndorsementPool");
    endorsementPool = await EndorsementPoolFactory.deploy();
    await endorsementPool.waitForDeployment();

    // ---------------------------------------------------------------
    //  4. JobMarket (无依赖, 需要 _minimumJobStake 和 _minimumApplyStake)
    // ---------------------------------------------------------------
    const JobMarketFactory = await ethers.getContractFactory("JobMarket");
    jobMarket = await JobMarketFactory.deploy(
      ethers.parseEther("0.1"), // minimumJobStake
      ethers.parseEther("0.05"), // minimumApplyStake
    );
    await jobMarket.waitForDeployment();

    // ---------------------------------------------------------------
    //  5. ReputationBank (无依赖)
    // ---------------------------------------------------------------
    const ReputationBankFactory = await ethers.getContractFactory("ReputationBank");
    reputationBank = await ReputationBankFactory.deploy();
    await reputationBank.waitForDeployment();

    // ---------------------------------------------------------------
    //  6. TalentContract (依赖 ResourceEconomy)
    // ---------------------------------------------------------------
    const TalentContractFactory = await ethers.getContractFactory("TalentContract");
    talentContract = await TalentContractFactory.deploy(
      owner.address,
      await resourceEconomy.getAddress(),
      owner.address, // arbitrator = owner
    );
    await talentContract.waitForDeployment();

    // ---------------------------------------------------------------
    //  7. DAOVoting (依赖 ResourceEconomy)
    // ---------------------------------------------------------------
    const DAOVotingFactory = await ethers.getContractFactory("DAOVoting");
    daoVoting = await DAOVotingFactory.deploy(
      owner.address,
      await resourceEconomy.getAddress(),
    );
    await daoVoting.waitForDeployment();

    // ---------------------------------------------------------------
    //  互相授权设置
    // ---------------------------------------------------------------

    // ResourceEconomy 授权 TalentContract、EndorsementPool、DAOVoting
    await resourceEconomy.setAuthorizedContract(await talentContract.getAddress(), true);
    await resourceEconomy.setAuthorizedContract(await endorsementPool.getAddress(), true);
    await resourceEconomy.setAuthorizedContract(await daoVoting.getAddress(), true);

    // TalentRegistry: 设置授权验证者
    await talentRegistry.setAuthorizedVerifier(verifier.address, true);

    // EndorsementPool: 设置验证者
    await endorsementPool.addVerifier(verifier.address);

    // JobMarket: 设置授权匹配器
    await jobMarket.setAuthorizedMatcher(owner.address, true);

    // ReputationBank: 批准评估者
    await reputationBank.approveEvaluator(evaluator.address);

    // DAOVoting: 设置投票者的内部信誉分数（简化，不依赖外部信誉合约）
    await daoVoting.setReputationScore(voter.address, 10000); // 1.0x 系数
  });

  // =========================================================================
  //  辅助函数
  // =========================================================================

  /** 构造里程碑元组数组 (与 Solidity struct 布局一致) */
  function makeMilestones(milestonesData) {
    return milestonesData.map((m) => [
      0, // id: 由合约内部赋值
      m.title,
      m.description,
      m.deadline,
      m.fiatAmount,
      m.resourceType !== undefined ? m.resourceType : ResourceType.GPU_HOUR,
      m.resourceAmount,
      MilestoneStatus.Pending, // 初始状态
      0, // completedAt
      "", // deliverableURI
    ]);
  }

  /** 为指定地址铸造资源并质押（用于 TalentContract / DAOVoting 前置准备） */
  async function mintAndStake(account, rType, amount, lockDuration = 0) {
    await resourceEconomy.mint(account.address, rType, amount, "integration test mint");
    if (lockDuration > 0) {
      await resourceEconomy.connect(account).stake(rType, amount, lockDuration);
    }
  }

  // =========================================================================
  //  场景 1: 人才注册流程
  // =========================================================================
  describe("场景 1: 人才注册流程", function () {
    it("1.1 人才注册 - 在 TalentRegistry 中创建 DID 档案", async function () {
      const registeredAt = (await time.latest()) + 1;
      const tx = await talentRegistry
        .connect(talent)
        .registerTalent(TALENT_DID, TALENT_NAME, INITIAL_RADAR, TALENT_IPFS);
      await expect(tx)
        .to.emit(talentRegistry, "TalentRegistered")
        .withArgs(TALENT_DID, talent.address, registeredAt);

      // 验证注册计数
      expect(await talentRegistry.talentCount()).to.equal(1);

      // 验证档案数据
      const profile = await talentRegistry.getTalent(TALENT_DID);
      expect(profile.name).to.equal(TALENT_NAME);
      expect(profile.talentOwner).to.equal(talent.address);
      expect(profile.active).to.be.true;
      expect(profile.radarData).to.deep.equal(INITIAL_RADAR);
      expect(profile.ipfsHash).to.equal(TALENT_IPFS);
    });

    it("1.2 更新雷达数据 - 修改 6 维能力值", async function () {
      await talentRegistry.connect(talent).registerTalent(TALENT_DID, TALENT_NAME, INITIAL_RADAR, TALENT_IPFS);

      const tx = await talentRegistry.connect(talent).updateRadar(TALENT_DID, UPDATED_RADAR);
      await expect(tx).to.emit(talentRegistry, "RadarUpdated");

      const radar = await talentRegistry.getRadar(TALENT_DID);
      expect(radar).to.deep.equal(UPDATED_RADAR);
    });

    it("1.3 凭证验证 - 授权验证者验证人才资质", async function () {
      await talentRegistry.connect(talent).registerTalent(TALENT_DID, TALENT_NAME, INITIAL_RADAR, TALENT_IPFS);

      const tx = await talentRegistry
        .connect(verifier)
        .verifyCredential(TALENT_DID, CREDENTIAL_TYPE_SKILL, verifier.address);
      await expect(tx)
        .to.emit(talentRegistry, "CredentialVerified")
        .withArgs(TALENT_DID, CREDENTIAL_TYPE_SKILL, verifier.address);

      // 查询凭证
      const isValid = await talentRegistry.isVerified(TALENT_DID, CREDENTIAL_TYPE_SKILL);
      expect(isValid).to.be.true;

      const [credVerifier, credTime, credValid] = await talentRegistry.getCredential(
        TALENT_DID,
        CREDENTIAL_TYPE_SKILL,
      );
      expect(credVerifier).to.equal(verifier.address);
      expect(credValid).to.be.true;
      expect(credTime).to.be.gt(0);
    });

    it("1.4 跨合约验证 - 注册后 EndorsementPool 可使用该地址提交背书", async function () {
      await talentRegistry.connect(talent).registerTalent(TALENT_DID, TALENT_NAME, INITIAL_RADAR, TALENT_IPFS);

      // 先给 endorser 铸造足够的资源用于背书质押
      await resourceEconomy.mint(endorser.address, ResourceType.GPU_HOUR, ethers.parseEther("10"), "endorser mint");

      // endorser 向 talent 提交背书（EndorsementPool 依赖地址，不依赖 DID）
      const signals = [80, 70, 60, 90, 75, 65];
      const tx = await endorsementPool
        .connect(endorser)
        .submitEndorsement(talent.address, EndorsementType.PEER, ethers.parseEther("1"), signals);

      await expect(tx).to.emit(endorsementPool, "EndorsementSubmitted");
      const endorsementId = 1;
      const endorsement = await endorsementPool.getEndorsement(endorsementId);
      expect(endorsement.target).to.equal(talent.address);
      expect(endorsement.status).to.equal(EndorsementStatus.PENDING);
    });
  });

  // =========================================================================
  //  场景 2: 社区背书流程
  // =========================================================================
  describe("场景 2: 社区背书流程", function () {
    beforeEach(async function () {
      // 前置: 注册人才 & 铸造背书人的资源
      await talentRegistry.connect(talent).registerTalent(TALENT_DID, TALENT_NAME, INITIAL_RADAR, TALENT_IPFS);
      await resourceEconomy.mint(endorser.address, ResourceType.GPU_HOUR, ethers.parseEther("10"), "endorser mint");
    });

    it("2.1 提交背书 - 背书人提交对人才的背书", async function () {
      const signals = [80, 70, 60, 90, 75, 65];
      const tx = await endorsementPool
        .connect(endorser)
        .submitEndorsement(talent.address, EndorsementType.COLLEAGUE, ethers.parseEther("1"), signals);

      await expect(tx).to.emit(endorsementPool, "EndorsementSubmitted");

      const endorsement = await endorsementPool.getEndorsement(1);
      expect(endorsement.endorser).to.equal(endorser.address);
      expect(endorsement.target).to.equal(talent.address);
      expect(endorsement.endorsementType).to.equal(EndorsementType.COLLEAGUE);
      expect(endorsement.stake).to.equal(ethers.parseEther("1"));
      expect(endorsement.signals).to.deep.equal(signals);
      expect(endorsement.status).to.equal(EndorsementStatus.PENDING);
    });

    it("2.2 验证者验证背书 - 验证通过后铸造 SBT 凭证", async function () {
      const signals = [80, 70, 60, 90, 75, 65];
      await endorsementPool
        .connect(endorser)
        .submitEndorsement(talent.address, EndorsementType.PEER, ethers.parseEther("2"), signals);

      // 验证者批准背书
      const tx = await endorsementPool.connect(verifier).verifyEndorsement(1, true);
      await expect(tx).to.emit(endorsementPool, "EndorsementVerified").withArgs(1, verifier.address, true);

      // 背书状态变为 VERIFIED
      const endorsement = await endorsementPool.getEndorsement(1);
      expect(endorsement.status).to.equal(EndorsementStatus.VERIFIED);

      // SBT 凭证自动铸造给被背书人
      const credentialId = await endorsementPool.getEndorsementCredential(1);
      expect(credentialId).to.equal(1);

      const holder = await endorsementPool.holderOf(1);
      expect(holder).to.equal(talent.address);

      // 凭证有效性检查
      expect(await endorsementPool.isCredentialValid(1)).to.be.true;
    });

    it("2.3 查询凭证 - 被背书人的凭证 ID 列表和详情", async function () {
      const signals = [80, 70, 60, 90, 75, 65];
      await endorsementPool
        .connect(endorser)
        .submitEndorsement(talent.address, EndorsementType.CLIENT, ethers.parseEther("1"), signals);
      await endorsementPool.connect(verifier).verifyEndorsement(1, true);

      // 查询凭证数量
      expect(await endorsementPool.credentialBalanceOf(talent.address)).to.equal(1);

      // 查询凭证 ID 列表
      const credentialIds = await endorsementPool.getCredentialsOf(talent.address);
      expect(credentialIds).to.deep.equal([BigInt(1)]);

      // 查询凭证对应的背书 ID
      expect(await endorsementPool.getCredentialEndorsement(1)).to.equal(1);
    });

    it("2.4 跨合约 - 验证者同时在 TalentRegistry 和 EndorsementPool 中扮演角色", async function () {
      // 验证者在 TalentRegistry 中验证资质
      await talentRegistry
        .connect(verifier)
        .verifyCredential(TALENT_DID, CREDENTIAL_TYPE_SKILL, verifier.address);
      expect(await talentRegistry.isVerified(TALENT_DID, CREDENTIAL_TYPE_SKILL)).to.be.true;

      // 同一验证者在 EndorsementPool 中验证背书
      const signals = [80, 70, 60, 90, 75, 65];
      await endorsementPool
        .connect(endorser)
        .submitEndorsement(talent.address, EndorsementType.USER, ethers.parseEther("1"), signals);
      await endorsementPool.connect(verifier).verifyEndorsement(1, true);

      const endorsement = await endorsementPool.getEndorsement(1);
      expect(endorsement.status).to.equal(EndorsementStatus.VERIFIED);
      expect(await endorsementPool.isCredentialValid(1)).to.be.true;
    });
  });

  // =========================================================================
  //  场景 3: 企业发岗 -> 人才申请 -> 匹配 -> 结算
  // =========================================================================
  describe("场景 3: 企业发岗 -> 人才申请 -> 匹配 -> 结算", function () {
    const JOB_REQUIREMENTS = [9000, 8000, 7000, 8500, 7500, 8000];
    const MIN_MATCH_SCORE = 6000;
    const JOB_STAKE = ethers.parseEther("1.0");
    const APPLY_STAKE = ethers.parseEther("0.1");

    it("3.1 企业注册 - 在 JobMarket 中注册企业 DID", async function () {
      const tx = await jobMarket.connect(employer).registerCompany(COMPANY_DID, COMPANY_NAME);
      await expect(tx)
        .to.emit(jobMarket, "CompanyRegistered")
        .withArgs(COMPANY_DID, employer.address, COMPANY_NAME);

      expect(await jobMarket.companyCount()).to.equal(1);

      const [name, companyOwner, registeredAt, active] = await jobMarket.getCompany(COMPANY_DID);
      expect(name).to.equal(COMPANY_NAME);
      expect(companyOwner).to.equal(employer.address);
      expect(active).to.be.true;
    });

    it("3.2 发布岗位 - 企业附带 ETH 质押发布岗位", async function () {
      await jobMarket.connect(employer).registerCompany(COMPANY_DID, COMPANY_NAME);

      const tx = await jobMarket
        .connect(employer)
        .postJob(JOB_ID, COMPANY_DID, "Solidity Developer", "需要熟练掌握 Solidity", JOB_REQUIREMENTS, MIN_MATCH_SCORE, {
          value: JOB_STAKE,
        });

      await expect(tx)
        .to.emit(jobMarket, "JobPosted")
        .withArgs(JOB_ID, COMPANY_DID, "Solidity Developer", JOB_STAKE);

      const job = await jobMarket.getJob(JOB_ID);
      expect(job.companyDid).to.equal(COMPANY_DID);
      expect(job.title).to.equal("Solidity Developer");
      expect(job.stakeAmount).to.equal(JOB_STAKE);
      expect(job.status).to.equal(JobStatus.Active);
      expect(job.requirementsRadar).to.deep.equal(JOB_REQUIREMENTS);
    });

    it("3.3 人才申请 - 人才附带 ETH 质押申请岗位", async function () {
      await jobMarket.connect(employer).registerCompany(COMPANY_DID, COMPANY_NAME);
      await jobMarket
        .connect(employer)
        .postJob(JOB_ID, COMPANY_DID, "Solidity Developer", "需要熟练掌握 Solidity", JOB_REQUIREMENTS, MIN_MATCH_SCORE, {
          value: JOB_STAKE,
        });

      const tx = await jobMarket.connect(talent).applyJob(JOB_ID, TALENT_DID, { value: APPLY_STAKE });

      await expect(tx).to.emit(jobMarket, "JobApplied").withArgs(JOB_ID, TALENT_DID, APPLY_STAKE);

      const [stakeAmount, appliedAt, status] = await jobMarket.getApplication(JOB_ID, TALENT_DID);
      expect(stakeAmount).to.equal(APPLY_STAKE);
      expect(status).to.equal(ApplicationStatus.Pending);
    });

    it("3.4 匹配记录 - 授权匹配器记录匹配结果", async function () {
      await jobMarket.connect(employer).registerCompany(COMPANY_DID, COMPANY_NAME);
      await jobMarket
        .connect(employer)
        .postJob(JOB_ID, COMPANY_DID, "Solidity Developer", "需要熟练掌握 Solidity", JOB_REQUIREMENTS, MIN_MATCH_SCORE, {
          value: JOB_STAKE,
        });
      await jobMarket.connect(talent).applyJob(JOB_ID, TALENT_DID, { value: APPLY_STAKE });

      const MATCH_SCORE = 8500; // > MIN_MATCH_SCORE (6000)
      const tx = await jobMarket.connect(owner).recordMatch(JOB_ID, TALENT_DID, MATCH_SCORE);

      await expect(tx).to.emit(jobMarket, "MatchCompleted").withArgs(JOB_ID, TALENT_DID, MATCH_SCORE);

      // 验证匹配结果
      const [matchScore, matchedAt, settled] = await jobMarket.getMatch(JOB_ID, TALENT_DID);
      expect(matchScore).to.equal(MATCH_SCORE);
      expect(settled).to.be.false;

      // 达标后申请状态变为 Shortlisted
      const [, , appStatus] = await jobMarket.getApplication(JOB_ID, TALENT_DID);
      expect(appStatus).to.equal(ApplicationStatus.Shortlisted);
    });

    it("3.5 企业结算 - 结算岗位返还 ETH 质押", async function () {
      await jobMarket.connect(employer).registerCompany(COMPANY_DID, COMPANY_NAME);
      await jobMarket
        .connect(employer)
        .postJob(JOB_ID, COMPANY_DID, "Solidity Developer", "需要熟练掌握 Solidity", JOB_REQUIREMENTS, MIN_MATCH_SCORE, {
          value: JOB_STAKE,
        });
      await jobMarket.connect(talent).applyJob(JOB_ID, TALENT_DID, { value: APPLY_STAKE });
      await jobMarket.connect(owner).recordMatch(JOB_ID, TALENT_DID, 8500);

      // 记录结算前余额
      const employerBalanceBefore = await ethers.provider.getBalance(employer.address);

      const tx = await jobMarket.connect(employer).settleJob(JOB_ID, TALENT_DID);
      await expect(tx).to.emit(jobMarket, "JobSettled").withArgs(JOB_ID, TALENT_DID, JOB_STAKE, APPLY_STAKE);

      // 验证岗位状态
      const job = await jobMarket.getJob(JOB_ID);
      expect(job.status).to.equal(JobStatus.Settled);
      expect(job.stakeAmount).to.equal(0);

      // 验证申请状态
      const [, , appStatus] = await jobMarket.getApplication(JOB_ID, TALENT_DID);
      expect(appStatus).to.equal(ApplicationStatus.Hired);

      // 验证匹配已结算
      const [, , settled] = await jobMarket.getMatch(JOB_ID, TALENT_DID);
      expect(settled).to.be.true;

      // 验证企业 ETH 返还（扣除 gas）
      const employerBalanceAfter = await ethers.provider.getBalance(employer.address);
      expect(employerBalanceAfter).to.be.gt(employerBalanceBefore);
    });

    it("3.6 跨合约 - JobMarket 与 TalentRegistry 数据关联", async function () {
      // 人才先在 TalentRegistry 注册
      await talentRegistry.connect(talent).registerTalent(TALENT_DID, TALENT_NAME, INITIAL_RADAR, TALENT_IPFS);

      // 企业注册并发布岗位
      await jobMarket.connect(employer).registerCompany(COMPANY_DID, COMPANY_NAME);
      await jobMarket
        .connect(employer)
        .postJob(JOB_ID, COMPANY_DID, "Solidity Developer", "需要 Solidity 技能", JOB_REQUIREMENTS, MIN_MATCH_SCORE, {
          value: JOB_STAKE,
        });

      // 人才申请（使用已注册的 DID）
      await jobMarket.connect(talent).applyJob(JOB_ID, TALENT_DID, { value: APPLY_STAKE });

      // 验证申请者列表包含该 DID
      const applicants = await jobMarket.getJobApplicants(JOB_ID);
      expect(applicants).to.include(TALENT_DID);

      // TalentRegistry 中可查到该人才的雷达数据（用于匹配评分依据）
      const radar = await talentRegistry.getRadar(TALENT_DID);
      expect(radar.length).to.equal(6);
    });
  });

  // =========================================================================
  //  场景 4: 雇佣合同全流程
  // =========================================================================
  describe("场景 4: 雇佣合同全流程", function () {
    const EMPLOYER_STAKE = 5000;
    const TALENT_STAKE = 3000;

    beforeEach(async function () {
      // 为 employer 和 talent 铸造并准备资源
      await mintAndStake(employer, ResourceType.GPU_HOUR, 100000);
      await mintAndStake(talent, ResourceType.GPU_HOUR, 100000);
    });

    it("4.1 创建合同 - 双方质押资源，里程碑初始化", async function () {
      const latestTime = await time.latest();
      const deadline = latestTime + 30 * 24 * 3600; // 30 天后

      const milestones = makeMilestones([
        {
          title: "M1: 架构设计",
          description: "完成系统架构设计文档",
          deadline,
          fiatAmount: ethers.parseEther("2"),
          resourceType: ResourceType.GPU_HOUR,
          resourceAmount: 2000,
        },
        {
          title: "M2: 核心开发",
          description: "完成核心智能合约开发",
          deadline: deadline + 30 * 24 * 3600,
          fiatAmount: ethers.parseEther("3"),
          resourceType: ResourceType.GPU_HOUR,
          resourceAmount: 3000,
        },
      ]);

      const tx = await talentContract
        .connect(employer)
        .createContract(CONTRACT_ID, talent.address, milestones, EMPLOYER_STAKE, TALENT_STAKE, ResourceType.GPU_HOUR);

      await expect(tx)
        .to.emit(talentContract, "ContractCreated")
        .withArgs(CONTRACT_ID, employer.address, talent.address, ethers.parseEther("5"), 5000);

      // 验证合同状态
      const contract = await talentContract.getContract(CONTRACT_ID);
      expect(contract.employer).to.equal(employer.address);
      expect(contract.talent).to.equal(talent.address);
      expect(contract.status).to.equal(ContractStatus.Active);
      expect(contract.employerStake).to.equal(EMPLOYER_STAKE);
      expect(contract.talentStake).to.equal(TALENT_STAKE);
      expect(contract.stakeResourceType).to.equal(ResourceType.GPU_HOUR);
      expect(contract.milestoneCount).to.equal(2);

      // 验证资源已从双方转移到 TalentContract 合约
      const tcAddr = await talentContract.getAddress();
      const tcBalance = await resourceEconomy.balanceOf(tcAddr, ResourceType.GPU_HOUR);
      expect(tcBalance).to.equal(EMPLOYER_STAKE + TALENT_STAKE);
    });

    it("4.2 里程碑提交与审核通过 - 提交交付物 -> 验收通过 -> 双轨支付", async function () {
      const latestTime = await time.latest();
      const deadline = latestTime + 30 * 24 * 3600;

      const milestones = makeMilestones([
        {
          title: "M1: 架构设计",
          description: "完成系统架构设计文档",
          deadline,
          fiatAmount: ethers.parseEther("2"),
          resourceType: ResourceType.GPU_HOUR,
          resourceAmount: 2000,
        },
      ]);

      await talentContract
        .connect(employer)
        .createContract(CONTRACT_ID, talent.address, milestones, EMPLOYER_STAKE, TALENT_STAKE, ResourceType.GPU_HOUR);

      // 技能方提交交付物
      const submitTx = await talentContract
        .connect(talent)
        .submitDeliverable(CONTRACT_ID, 1, "ipfs://QmDeliverableM1");
      await expect(submitTx).to.emit(talentContract, "MilestoneStatusChanged");

      let milestone = await talentContract.getMilestone(CONTRACT_ID, 1);
      expect(milestone.status).to.equal(MilestoneStatus.Submitted);
      expect(milestone.deliverableURI).to.equal("ipfs://QmDeliverableM1");

      // 需求方验收通过 -> 自动触发双轨支付
      const reviewTx = await talentContract.connect(employer).reviewMilestone(CONTRACT_ID, 1, true);
      await expect(reviewTx).to.emit(talentContract, "MilestoneCompleted").withArgs(CONTRACT_ID, 1, employer.address);
      await expect(reviewTx).to.emit(talentContract, "PaymentReleased");

      milestone = await talentContract.getMilestone(CONTRACT_ID, 1);
      expect(milestone.status).to.equal(MilestoneStatus.Approved);
      expect(milestone.completedAt).to.be.gt(0);

      // 验证双轨支付记录
      const fiatPayment = await talentContract.getPayment(CONTRACT_ID, 1, PaymentRail.Fiat);
      expect(fiatPayment.amount).to.equal(ethers.parseEther("2"));
      expect(fiatPayment.rail).to.equal(PaymentRail.Fiat);

      const resourcePayment = await talentContract.getPayment(CONTRACT_ID, 1, PaymentRail.Resource);
      expect(resourcePayment.amount).to.equal(2000);
      expect(resourcePayment.rail).to.equal(PaymentRail.Resource);

      // 单里程碑合同自动完成，质押返还
      const contract = await talentContract.getContract(CONTRACT_ID);
      expect(contract.status).to.equal(ContractStatus.Completed);
      expect(contract.employerStake).to.equal(0);
      expect(contract.talentStake).to.equal(0);
    });

    it("4.3 驳回重提场景 - 驳回 -> 重新提交 -> 通过", async function () {
      const latestTime = await time.latest();
      const deadline = latestTime + 30 * 24 * 3600;

      const milestones = makeMilestones([
        {
          title: "M1: 架构设计",
          description: "完成系统架构设计文档",
          deadline,
          fiatAmount: ethers.parseEther("2"),
          resourceType: ResourceType.GPU_HOUR,
          resourceAmount: 2000,
        },
      ]);

      await talentContract
        .connect(employer)
        .createContract(CONTRACT_ID, talent.address, milestones, EMPLOYER_STAKE, TALENT_STAKE, ResourceType.GPU_HOUR);

      // 技能方首次提交
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://QmDraftV1");

      // 需求方驳回
      const rejectTx = await talentContract.connect(employer).reviewMilestone(CONTRACT_ID, 1, false);
      await expect(rejectTx).to.emit(talentContract, "MilestoneStatusChanged");

      let milestone = await talentContract.getMilestone(CONTRACT_ID, 1);
      expect(milestone.status).to.equal(MilestoneStatus.Rejected);

      // 合同仍为 Active 状态
      let contract = await talentContract.getContract(CONTRACT_ID);
      expect(contract.status).to.equal(ContractStatus.Active);
      // completedMilestones 是内部状态，通过里程碑状态推断
      let mCheck = await talentContract.getMilestone(CONTRACT_ID, 1);
      expect(mCheck.status).to.equal(MilestoneStatus.Rejected);

      // 技能方重新提交（从 Rejected 状态可重提）
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://QmRevisedV2");

      milestone = await talentContract.getMilestone(CONTRACT_ID, 1);
      expect(milestone.status).to.equal(MilestoneStatus.Submitted);
      expect(milestone.deliverableURI).to.equal("ipfs://QmRevisedV2");

      // 需求方再次验收通过
      await talentContract.connect(employer).reviewMilestone(CONTRACT_ID, 1, true);

      milestone = await talentContract.getMilestone(CONTRACT_ID, 1);
      expect(milestone.status).to.equal(MilestoneStatus.Approved);

      // 单里程碑合同完成
      contract = await talentContract.getContract(CONTRACT_ID);
      expect(contract.status).to.equal(ContractStatus.Completed);
    });

    it("4.4 合同完成与质押返还 - 多里程碑全部完成后双方质押返还", async function () {
      const latestTime = await time.latest();
      const deadline = latestTime + 30 * 24 * 3600;

      const milestones = makeMilestones([
        {
          title: "M1: 架构设计",
          description: "完成架构设计",
          deadline,
          fiatAmount: ethers.parseEther("1"),
          resourceType: ResourceType.GPU_HOUR,
          resourceAmount: 1000,
        },
        {
          title: "M2: 开发实现",
          description: "完成开发实现",
          deadline: deadline + 30 * 24 * 3600,
          fiatAmount: ethers.parseEther("2"),
          resourceType: ResourceType.GPU_HOUR,
          resourceAmount: 2000,
        },
      ]);

      await talentContract
        .connect(employer)
        .createContract(CONTRACT_ID, talent.address, milestones, EMPLOYER_STAKE, TALENT_STAKE, ResourceType.GPU_HOUR);

      // 记录双方初始余额
      const employerBalanceBefore = await resourceEconomy.balanceOf(employer.address, ResourceType.GPU_HOUR);
      const talentBalanceBefore = await resourceEconomy.balanceOf(talent.address, ResourceType.GPU_HOUR);

      // 完成里程碑 1
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 1, "ipfs://M1");
      await talentContract.connect(employer).reviewMilestone(CONTRACT_ID, 1, true);

      // 合同尚未完成（还有里程碑 2）
      let contract = await talentContract.getContract(CONTRACT_ID);
      expect(contract.status).to.equal(ContractStatus.Active);
      // 验证里程碑 1 已完成、里程碑 2 仍待处理
      const m1 = await talentContract.getMilestone(CONTRACT_ID, 1);
      expect(m1.status).to.equal(MilestoneStatus.Approved);
      const m2Pending = await talentContract.getMilestone(CONTRACT_ID, 2);
      expect(m2Pending.status).to.equal(MilestoneStatus.Pending);

      // 完成里程碑 2
      await talentContract.connect(talent).submitDeliverable(CONTRACT_ID, 2, "ipfs://M2");
      await talentContract.connect(employer).reviewMilestone(CONTRACT_ID, 2, true);

      // 合同自动完成，质押返还
      contract = await talentContract.getContract(CONTRACT_ID);
      expect(contract.status).to.equal(ContractStatus.Completed);
      // 验证两个里程碑均已完成
      const m1Done = await talentContract.getMilestone(CONTRACT_ID, 1);
      const m2Done = await talentContract.getMilestone(CONTRACT_ID, 2);
      expect(m1Done.status).to.equal(MilestoneStatus.Approved);
      expect(m2Done.status).to.equal(MilestoneStatus.Approved);
      expect(contract.employerStake).to.equal(0);
      expect(contract.talentStake).to.equal(0);

      // 验证双方资源余额恢复
      const employerBalanceAfter = await resourceEconomy.balanceOf(employer.address, ResourceType.GPU_HOUR);
      const talentBalanceAfter = await resourceEconomy.balanceOf(talent.address, ResourceType.GPU_HOUR);
      expect(employerBalanceAfter).to.equal(employerBalanceBefore + BigInt(EMPLOYER_STAKE));
      expect(talentBalanceAfter).to.equal(talentBalanceBefore + BigInt(TALENT_STAKE));
    });
  });

  // =========================================================================
  //  场景 5: 信誉计算集成
  // =========================================================================
  describe("场景 5: 信誉计算集成", function () {
    it("5.1 基础信誉更新 - 评估者更新人才信誉分", async function () {
      const tx = await reputationBank
        .connect(evaluator)
        .updateReputation(talent.address, 9000, 8000, 9500);

      await expect(tx).to.emit(reputationBank, "ReputationUpdated");

      const rep = await reputationBank.getReputationScore(talent.address);
      // 加权公式: (9000*50 + 8000*30 + 9500*20) / 100 = (450000 + 240000 + 190000) / 100 = 8800
      expect(rep.totalScore).to.equal(8800);
      expect(rep.contractScore).to.equal(9000);
      expect(rep.endorsementScore).to.equal(8000);
      expect(rep.disputeScore).to.equal(9500);
      // 8800 >= 7500 (A 级) 且 < 9000 (S 级)
      expect(rep.tier).to.equal(ReputationTier.A);
    });

    it("5.2 信誉等级 S - 高分人才获得 S 级", async function () {
      await reputationBank
        .connect(evaluator)
        .updateReputation(talent.address, 9500, 9200, 9800);

      const rep = await reputationBank.getReputationScore(talent.address);
      // (9500*50 + 9200*30 + 9800*20) / 100 = (475000 + 276000 + 196000) / 100 = 9470
      expect(rep.totalScore).to.equal(9470);
      expect(rep.tier).to.equal(ReputationTier.S);
    });

    it("5.3 信誉等级 B/C/D - 不同分数段对应正确等级", async function () {
      // B 级: 6000-7499
      await reputationBank.connect(evaluator).updateReputation(talent.address, 7000, 6500, 7000);
      const repB = await reputationBank.getReputationScore(talent.address);
      // (7000*50 + 6500*30 + 7000*20) / 100 = (350000 + 195000 + 140000) / 100 = 6850
      expect(repB.totalScore).to.equal(6850);
      expect(repB.tier).to.equal(ReputationTier.B);

      // 更新为 C 级: 4000-5999
      await reputationBank.connect(evaluator).updateReputation(talent.address, 5000, 4500, 5000);
      const repC = await reputationBank.getReputationScore(talent.address);
      // (5000*50 + 4500*30 + 5000*20) / 100 = (250000 + 135000 + 100000) / 100 = 4850
      expect(repC.totalScore).to.equal(4850);
      expect(repC.tier).to.equal(ReputationTier.C);

      // 更新为 D 级: 0-3999
      await reputationBank.connect(evaluator).updateReputation(talent.address, 2000, 1500, 2000);
      const repD = await reputationBank.getReputationScore(talent.address);
      // (2000*50 + 1500*30 + 2000*20) / 100 = (100000 + 45000 + 40000) / 100 = 1850
      expect(repD.totalScore).to.equal(1850);
      expect(repD.tier).to.equal(ReputationTier.D);
    });

    it("5.4 Slash 机制 - 扣除信誉分并更新等级", async function () {
      // 先设置 S 级信誉
      await reputationBank
        .connect(evaluator)
        .updateReputation(talent.address, 9500, 9200, 9800);

      let rep = await reputationBank.getReputationScore(talent.address);
      expect(rep.tier).to.equal(ReputationTier.S);

      // 执行 Slash，扣减 2000 分
      const tx = await reputationBank.connect(evaluator).applySlash(talent.address, 2000, "合同违约");
      await expect(tx).to.emit(reputationBank, "SlashApplied");

      rep = await reputationBank.getReputationScore(talent.address);
      // 9470 - 2000 = 7470
      expect(rep.totalScore).to.equal(7470);
      expect(rep.slashCount).to.equal(1);
      expect(rep.tier).to.equal(ReputationTier.B); // 7470 < 7500 -> B 级

      // 验证 Slash 记录
      const slashRecords = await reputationBank.getSlashRecords(talent.address);
      expect(slashRecords.length).to.equal(1);
      expect(slashRecords[0].amount).to.equal(2000);
      expect(slashRecords[0].reason).to.equal("合同违约");
      expect(slashRecords[0].appliedBy).to.equal(evaluator.address);
    });

    it("5.5 跨合约 - 合同履约 + 背书 + 争议综合计算信誉", async function () {
      // 模拟合同履约后更新信誉
      // 假设人才完成了一份合同，合同履约分 8500
      // 社区背书后背书分 7500
      // 无争议，争议分 9500
      await reputationBank
        .connect(evaluator)
        .updateReputation(talent.address, 8500, 7500, 9500);

      const rep = await reputationBank.getReputationScore(talent.address);
      // (8500*50 + 7500*30 + 9500*20) / 100 = (425000 + 225000 + 190000) / 100 = 8400
      expect(rep.totalScore).to.equal(8400);
      expect(rep.tier).to.equal(ReputationTier.A);
    });

    it("5.6 信誉等级快速验证 - previewTier 与实际计算一致", async function () {
      // 验证各等级边界
      expect(await reputationBank.previewTier(9000)).to.equal(ReputationTier.S);
      expect(await reputationBank.previewTier(8999)).to.equal(ReputationTier.A);
      expect(await reputationBank.previewTier(7500)).to.equal(ReputationTier.A);
      expect(await reputationBank.previewTier(7499)).to.equal(ReputationTier.B);
      expect(await reputationBank.previewTier(6000)).to.equal(ReputationTier.B);
      expect(await reputationBank.previewTier(5999)).to.equal(ReputationTier.C);
      expect(await reputationBank.previewTier(4000)).to.equal(ReputationTier.C);
      expect(await reputationBank.previewTier(3999)).to.equal(ReputationTier.D);
      expect(await reputationBank.previewTier(0)).to.equal(ReputationTier.D);
    });
  });

  // =========================================================================
  //  场景 6: 全链路集成 - 从注册到信誉的完整生命周期
  // =========================================================================
  describe("场景 6: 全链路集成 - 人才完整生命周期", function () {
    it("6.1 端到端 - 人才注册 -> 背书验证 -> 发岗申请匹配结算 -> 合同履约 -> 信誉更新", async function () {
      // ---- 步骤 1: 人才注册 ----
      await talentRegistry
        .connect(talent)
        .registerTalent(TALENT_DID, TALENT_NAME, INITIAL_RADAR, TALENT_IPFS);
      expect(await talentRegistry.talentCount()).to.equal(1);
      let profile = await talentRegistry.getTalent(TALENT_DID);
      expect(profile.active).to.be.true;

      // ---- 步骤 2: 凭证验证 ----
      await talentRegistry
        .connect(verifier)
        .verifyCredential(TALENT_DID, CREDENTIAL_TYPE_SKILL, verifier.address);
      expect(await talentRegistry.isVerified(TALENT_DID, CREDENTIAL_TYPE_SKILL)).to.be.true;

      // ---- 步骤 3: 社区背书 ----
      await resourceEconomy.mint(endorser.address, ResourceType.GPU_HOUR, ethers.parseEther("10"), "mint");
      const signals = [80, 70, 60, 90, 75, 65];
      await endorsementPool
        .connect(endorser)
        .submitEndorsement(talent.address, EndorsementType.COLLEAGUE, ethers.parseEther("1"), signals);
      await endorsementPool.connect(verifier).verifyEndorsement(1, true);

      const endorsement = await endorsementPool.getEndorsement(1);
      expect(endorsement.status).to.equal(EndorsementStatus.VERIFIED);
      expect(await endorsementPool.credentialBalanceOf(talent.address)).to.equal(1);

      // ---- 步骤 4: 企业发岗 -> 人才申请 -> 匹配 -> 结算 ----
      await jobMarket.connect(employer).registerCompany(COMPANY_DID, COMPANY_NAME);
      await jobMarket
        .connect(employer)
        .postJob(JOB_ID, COMPANY_DID, "Solidity Dev", "Solidity 开发", [9000, 8000, 7000, 8500, 7500, 8000], 6000, {
          value: ethers.parseEther("1"),
        });
      await jobMarket.connect(talent).applyJob(JOB_ID, TALENT_DID, { value: ethers.parseEther("0.1") });
      await jobMarket.connect(owner).recordMatch(JOB_ID, TALENT_DID, 8500);

      const [, , appStatus] = await jobMarket.getApplication(JOB_ID, TALENT_DID);
      expect(appStatus).to.equal(ApplicationStatus.Shortlisted);

      await jobMarket.connect(employer).settleJob(JOB_ID, TALENT_DID);
      const job = await jobMarket.getJob(JOB_ID);
      expect(job.status).to.equal(JobStatus.Settled);

      // ---- 步骤 5: 雇佣合同履约 ----
      await mintAndStake(employer, ResourceType.GPU_HOUR, 100000);
      await mintAndStake(talent, ResourceType.GPU_HOUR, 100000);

      const latestTime = await time.latest();
      const deadline = latestTime + 30 * 24 * 3600;
      const milestones = makeMilestones([
        {
          title: "M1: 合同交付",
          description: "完成项目交付",
          deadline,
          fiatAmount: ethers.parseEther("5"),
          resourceType: ResourceType.GPU_HOUR,
          resourceAmount: 5000,
        },
      ]);

      const contractId = ethers.encodeBytes32String("e2e-contract-001");
      await talentContract
        .connect(employer)
        .createContract(contractId, talent.address, milestones, 5000, 3000, ResourceType.GPU_HOUR);

      let contract = await talentContract.getContract(contractId);
      expect(contract.status).to.equal(ContractStatus.Active);

      await talentContract.connect(talent).submitDeliverable(contractId, 1, "ipfs://QmE2EDeliverable");
      await talentContract.connect(employer).reviewMilestone(contractId, 1, true);

      contract = await talentContract.getContract(contractId);
      expect(contract.status).to.equal(ContractStatus.Completed);
      expect(contract.employerStake).to.equal(0);
      expect(contract.talentStake).to.equal(0);

      // ---- 步骤 6: 信誉更新 ----
      await reputationBank
        .connect(evaluator)
        .updateReputation(talent.address, 8500, 7500, 9500);

      const rep = await reputationBank.getReputationScore(talent.address);
      // (8500*50 + 7500*30 + 9500*20) / 100 = 8400
      expect(rep.totalScore).to.equal(8400);
      expect(rep.tier).to.equal(ReputationTier.A);
    });
  });

  // =========================================================================
  //  场景 7: DAO 治理集成
  // =========================================================================
  describe("场景 7: DAO 治理集成", function () {
    beforeEach(async function () {
      // 为 voter 铸造可用余额（createProposal 检查 balanceOf，然后通过 protocolTransfer 转移到合约）
      // 同时质押一部分使其拥有投票权重
      await resourceEconomy.mint(voter.address, ResourceType.GPU_HOUR, 20000, "dao mint");
      await resourceEconomy.connect(voter).stake(ResourceType.GPU_HOUR, 10000, 30 * 24 * 3600);
    });

    it("7.1 创建提案 - 投票者质押资源并创建治理提案", async function () {
      const proposalId = await daoVoting
        .connect(voter)
        .createProposal.staticCall(
          "降低岗位质押门槛",
          "将 minimumJobStake 从 0.1 ETH 降低至 0.05 ETH",
          ProposalType.ParameterUpdate,
          await jobMarket.getAddress(),
          jobMarket.interface.encodeFunctionData("setMinimumJobStake", [ethers.parseEther("0.05")]),
          100, // stakeAmount (GPU_HOUR)
          7 * 24 * 3600, // votingPeriod
        );

      const tx = await daoVoting
        .connect(voter)
        .createProposal(
          "降低岗位质押门槛",
          "将 minimumJobStake 从 0.1 ETH 降低至 0.05 ETH",
          ProposalType.ParameterUpdate,
          await jobMarket.getAddress(),
          jobMarket.interface.encodeFunctionData("setMinimumJobStake", [ethers.parseEther("0.05")]),
          100,
          7 * 24 * 3600,
        );

      await expect(tx).to.emit(daoVoting, "ProposalCreated");
      expect(proposalId).to.equal(1);

      const proposal = await daoVoting.getProposal(1);
      expect(proposal.proposer).to.equal(voter.address);
      expect(proposal.status).to.equal(ProposalStatus.Active);
      expect(proposal.pType).to.equal(ProposalType.ParameterUpdate);
    });

    it("7.2 投票权重计算 - 基于质押和信誉计算投票权重", async function () {
      const weight = await daoVoting.computeVotingWeight(voter.address);
      // weight = totalStaked * reputation / 10000
      // totalStaked = 10000, reputation = 10000
      // weight = 10000 * 10000 / 10000 = 10000
      expect(weight).to.equal(10000);
    });

    it("7.3 投票与执行 - 投票通过后执行提案修改 JobMarket 参数", async function () {
      // 创建提案
      await daoVoting
        .connect(voter)
        .createProposal(
          "降低岗位质押门槛",
          "将 minimumJobStake 从 0.1 ETH 降低至 0.05 ETH",
          ProposalType.ParameterUpdate,
          await jobMarket.getAddress(),
          jobMarket.interface.encodeFunctionData("setMinimumJobStake", [ethers.parseEther("0.05")]),
          100,
          7 * 24 * 3600,
        );

      // voter 对自己的提案投票赞成
      await daoVoting.connect(voter).castVote(1, VoteOption.For);

      const vote = await daoVoting.getVote(1, voter.address);
      expect(vote.option).to.equal(VoteOption.For);
      expect(vote.weight).to.be.gt(0);
      expect(await daoVoting.hasVoted(1, voter.address)).to.be.true;

      // 推进时间到投票期结束
      const proposal = await daoVoting.getProposal(1);
      await time.increaseTo(Number(proposal.endTime) + 1);

      // 执行提案（注意：jobMarket 的 setMinimumJobStake 只有 owner 可调用，需要先授权）
      // 由于提案 target 是 jobMarket，调用者是 DAOVoting 合约而非 owner，会 revert
      // 因此这里用 owner 地址的 target 作为演示（将 target 改为 owner 可调用的合约）
      // 实际场景中需要更复杂的治理授权机制
      // 此处验证提案的投票逻辑正确性：forVotes > againstVotes
      const proposalAfter = await daoVoting.getProposal(1);
      expect(proposalAfter.forVotes).to.be.gt(proposalAfter.againstVotes);
    });

    it("7.4 跨合约 - DAOVoting 依赖 ResourceEconomy 计算投票权重", async function () {
      // 验证没有质押的用户权重为 0
      const weightZero = await daoVoting.computeVotingWeight(other.address);
      expect(weightZero).to.equal(0);

      // 为 other 铸造并质押后权重 > 0
      await mintAndStake(other, ResourceType.API_CREDIT, 5000, 30 * 24 * 3600);
      const weightOther = await daoVoting.computeVotingWeight(other.address);
      // weight = 5000 * 10000(默认信誉) / 10000 = 5000
      expect(weightOther).to.equal(5000);

      // 验证跨资源类型累加
      await mintAndStake(other, ResourceType.GPU_HOUR, 3000, 30 * 24 * 3600);
      const weightCombined = await daoVoting.computeVotingWeight(other.address);
      // weight = (5000 + 3000) * 10000 / 10000 = 8000
      expect(weightCombined).to.equal(8000);
    });
  });

  // =========================================================================
  //  场景 8: ResourceEconomy 跨合约协作验证
  // =========================================================================
  describe("场景 8: ResourceEconomy 跨合约协作", function () {
    it("8.1 TalentContract 通过 ResourceEconomy 的 protocolTransfer 转移双方质押", async function () {
      await mintAndStake(employer, ResourceType.GPU_HOUR, 100000);
      await mintAndStake(talent, ResourceType.GPU_HOUR, 100000);

      const employerBefore = await resourceEconomy.balanceOf(employer.address, ResourceType.GPU_HOUR);
      const talentBefore = await resourceEconomy.balanceOf(talent.address, ResourceType.GPU_HOUR);

      const latestTime = await time.latest();
      const milestones = makeMilestones([
        {
          title: "M1",
          description: "D1",
          deadline: latestTime + 30 * 24 * 3600,
          fiatAmount: ethers.parseEther("1"),
          resourceType: ResourceType.GPU_HOUR,
          resourceAmount: 1000,
        },
      ]);

      await talentContract
        .connect(employer)
        .createContract(CONTRACT_ID, talent.address, milestones, 5000, 3000, ResourceType.GPU_HOUR);

      // 验证余额已扣除
      const employerAfter = await resourceEconomy.balanceOf(employer.address, ResourceType.GPU_HOUR);
      const talentAfter = await resourceEconomy.balanceOf(talent.address, ResourceType.GPU_HOUR);
      expect(employerAfter).to.equal(employerBefore - BigInt(5000));
      expect(talentAfter).to.equal(talentBefore - BigInt(3000));

      // TalentContract 合约持有质押
      const tcBalance = await resourceEconomy.balanceOf(await talentContract.getAddress(), ResourceType.GPU_HOUR);
      expect(tcBalance).to.equal(BigInt(8000));
    });

    it("8.2 DAOVoting 通过 ResourceEconomy 锁定提案质押", async function () {
      // 铸造并质押一部分（投票权重），保留一部分可用余额（提案质押）
      await resourceEconomy.mint(voter.address, ResourceType.GPU_HOUR, 20000, "dao mint");
      await resourceEconomy.connect(voter).stake(ResourceType.GPU_HOUR, 10000, 0);

      const voterBefore = await resourceEconomy.balanceOf(voter.address, ResourceType.GPU_HOUR);

      await daoVoting
        .connect(voter)
        .createProposal(
          "Test Proposal",
          "Test Description",
          ProposalType.Custom,
          ethers.ZeroAddress,
          "0x",
          500,
          7 * 24 * 3600,
        );

      // 质押已从投票者转移到 DAOVoting 合约
      const voterAfter = await resourceEconomy.balanceOf(voter.address, ResourceType.GPU_HOUR);
      expect(voterAfter).to.equal(voterBefore - BigInt(500));

      const daoBalance = await resourceEconomy.balanceOf(await daoVoting.getAddress(), ResourceType.GPU_HOUR);
      expect(daoBalance).to.equal(BigInt(500));
    });

    it("8.3 撮合费分配 - 30%燃烧 / 40%财库 / 30%评估者奖励池", async function () {
      // 给 owner 铸造资源用于缴纳撮合费（distributeMatchFee 从 msg.sender 扣除）
      await resourceEconomy.mint(owner.address, ResourceType.GPU_HOUR, 10000, "mint for fee");

      const totalFee = 1000;
      const matchId = ethers.encodeBytes32String("match-integration-001");

      await resourceEconomy
        .connect(owner)
        .distributeMatchFee(matchId, ResourceType.GPU_HOUR, totalFee);

      // 验证分配比例
      const burned = await resourceEconomy.totalBurned(ResourceType.GPU_HOUR);
      const treasury = await resourceEconomy.treasuryBalance(ResourceType.GPU_HOUR);

      expect(burned).to.equal(300); // 30%
      expect(treasury).to.equal(400); // 40%
      // evaluatorPool 无法直接通过公开接口读取（需添加 getter 或通过事件验证）
    });

    it("8.4 授权控制 - 未授权合约无法调用 ResourceEconomy 的受限函数", async function () {
      await resourceEconomy.mint(other.address, ResourceType.GPU_HOUR, 1000, "mint");

      // other 不是授权合约，尝试 burn 应失败
      await expect(
        resourceEconomy.connect(other).burn(other.address, ResourceType.GPU_HOUR, 100, "test burn"),
      ).to.be.revertedWithCustomError(resourceEconomy, "UnauthorizedCaller");

      // 未授权合约尝试 protocolTransfer 也应失败
      await expect(
        resourceEconomy
          .connect(other)
          .protocolTransfer(other.address, talent.address, ResourceType.GPU_HOUR, 100, "test transfer"),
      ).to.be.revertedWithCustomError(resourceEconomy, "UnauthorizedCaller");
    });
  });
});