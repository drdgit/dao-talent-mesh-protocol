const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("DAOVoting", function () {
  let resourceEconomy;
  let daoVoting;
  let owner, proposer, voter1, voter2, voter3, unauthorized;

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

  // 基础质押数量，用于满足 quorum（100 * 1e18）和创建提案
  const BASE_STAKE = ethers.parseEther("200");
  const PROPOSAL_STAKE = ethers.parseEther("10");
  const MINT_AMOUNT = ethers.parseEther("10000");

  async function mintAndStake(user, stakeAmount, resourceType = ResourceType.GPU_HOUR) {
    // 先给用户 mint 资源
    await resourceEconomy.mint(user.address, resourceType, MINT_AMOUNT, "test mint");
    // 用户 stake 一部分资源（用于投票权重）
    await resourceEconomy.connect(user).stake(resourceType, stakeAmount, 0);
  }

  async function createSampleProposal(creator, stake = PROPOSAL_STAKE, votingPeriod = 86400) {
    // 确保创建者有足够余额用于提案质押
    const balance = await resourceEconomy.balanceOf(creator.address, ResourceType.GPU_HOUR);
    if (balance < stake) {
      await resourceEconomy.mint(creator.address, ResourceType.GPU_HOUR, MINT_AMOUNT, "test mint");
    }

    const tx = await daoVoting.connect(creator).createProposal(
      "Test Proposal",
      "This is a test proposal",
      ProposalType.ParameterUpdate,
      ethers.ZeroAddress,
      "0x",
      stake,
      votingPeriod
    );
    const receipt = await tx.wait();
    // 从事件获取 proposalId（event ProposalCreated(uint256 indexed proposalId, address indexed proposer, ProposalType indexed pType, uint256 stake)）
    const event = receipt.logs.find(
      (log) => log.fragment && log.fragment.name === "ProposalCreated"
    );
    return event ? event.args[0] : (await daoVoting.proposalCount());
  }

  beforeEach(async function () {
    [owner, proposer, voter1, voter2, voter3, unauthorized] = await ethers.getSigners();

    // 部署 ResourceEconomy
    const ResourceEconomy = await ethers.getContractFactory("ResourceEconomy");
    resourceEconomy = await ResourceEconomy.deploy(owner.address);
    await resourceEconomy.waitForDeployment();

    // 部署 DAOVoting
    const DAOVoting = await ethers.getContractFactory("DAOVoting");
    daoVoting = await DAOVoting.deploy(owner.address, await resourceEconomy.getAddress());
    await daoVoting.waitForDeployment();

    // 在 ResourceEconomy 中授权 DAOVoting 合约
    await resourceEconomy.setAuthorizedContract(await daoVoting.getAddress(), true);

    // 给测试用户 mint 并 stake 资源（用于投票权重）
    await mintAndStake(proposer, BASE_STAKE);
    await mintAndStake(voter1, BASE_STAKE);
    await mintAndStake(voter2, BASE_STAKE);
    await mintAndStake(voter3, BASE_STAKE);
  });

  /*//////////////////////////////////////////////////////////////
                          1. 提案创建测试
  //////////////////////////////////////////////////////////////*/

  describe("Proposal Creation", function () {
    it("should create a proposal with valid parameters", async function () {
      const tx = await daoVoting.connect(proposer).createProposal(
        "Upgrade Protocol",
        "Upgrade to v2",
        ProposalType.ProtocolUpgrade,
        ethers.ZeroAddress,
        "0x",
        PROPOSAL_STAKE,
        86400
      );
      await expect(tx)
        .to.emit(daoVoting, "ProposalCreated")
        .withArgs(1, proposer.address, ProposalType.ProtocolUpgrade, PROPOSAL_STAKE);

      expect(await daoVoting.proposalCount()).to.equal(1);

      const proposal = await daoVoting.getProposal(1);
      expect(proposal.id).to.equal(1);
      expect(proposal.proposer).to.equal(proposer.address);
      expect(proposal.title).to.equal("Upgrade Protocol");
      expect(proposal.description).to.equal("Upgrade to v2");
      expect(proposal.pType).to.equal(ProposalType.ProtocolUpgrade);
      expect(proposal.status).to.equal(ProposalStatus.Active);
      expect(proposal.stakeRequired).to.equal(PROPOSAL_STAKE);
      expect(proposal.target).to.equal(ethers.ZeroAddress);
    });

    it("should use default voting period when votingPeriod is 0", async function () {
      await daoVoting.connect(proposer).createProposal(
        "Default Period Proposal",
        "Test default period",
        ProposalType.Custom,
        ethers.ZeroAddress,
        "0x",
        PROPOSAL_STAKE,
        0
      );

      const proposal = await daoVoting.getProposal(1);
      expect(proposal.endTime - proposal.startTime).to.equal(7 * 24 * 60 * 60); // 7 days
    });

    it("should revert when stake amount is 0", async function () {
      await expect(
        daoVoting.connect(proposer).createProposal(
          "No Stake",
          "No stake proposal",
          ProposalType.Custom,
          ethers.ZeroAddress,
          "0x",
          0,
          86400
        )
      ).to.be.revertedWithCustomError(daoVoting, "InsufficientProposalStake");
    });

    it("should revert when proposer has insufficient balance for stake", async function () {
      await expect(
        daoVoting.connect(unauthorized).createProposal(
          "Hack Proposal",
          "Trying to create without balance",
          ProposalType.Custom,
          ethers.ZeroAddress,
          "0x",
          ethers.parseEther("1"),
          86400
        )
      ).to.be.revertedWithCustomError(daoVoting, "InsufficientProposalStake");
    });

    it("should lock stake amount in contract upon creation", async function () {
      const proposerBalanceBefore = await resourceEconomy.balanceOf(proposer.address, ResourceType.GPU_HOUR);
      await createSampleProposal(proposer);
      const proposerBalanceAfter = await resourceEconomy.balanceOf(proposer.address, ResourceType.GPU_HOUR);

      // 质押被 protocolTransfer 转移到 DAOVoting 合约
      expect(proposerBalanceAfter).to.equal(proposerBalanceBefore - PROPOSAL_STAKE);
      const contractBalance = await resourceEconomy.balanceOf(await daoVoting.getAddress(), ResourceType.GPU_HOUR);
      expect(contractBalance).to.equal(PROPOSAL_STAKE);
    });
  });

  /*//////////////////////////////////////////////////////////////
                          2. 投票测试
  //////////////////////////////////////////////////////////////*/

  describe("Voting", function () {
    beforeEach(async function () {
      await createSampleProposal(proposer);
    });

    it("should allow voting For", async function () {
      await daoVoting.connect(voter1).castVote(1, VoteOption.For);
      const vote = await daoVoting.getVote(1, voter1.address);
      expect(vote.voter).to.equal(voter1.address);
      expect(vote.option).to.equal(VoteOption.For);
      expect(vote.weight).to.equal(BASE_STAKE); // 默认信誉系数为 10000，权重 = stake

      const proposal = await daoVoting.getProposal(1);
      expect(proposal.forVotes).to.equal(BASE_STAKE);
      expect(proposal.againstVotes).to.equal(0);
      expect(proposal.abstainVotes).to.equal(0);
    });

    it("should allow voting Against", async function () {
      await daoVoting.connect(voter1).castVote(1, VoteOption.Against);
      const vote = await daoVoting.getVote(1, voter1.address);
      expect(vote.option).to.equal(VoteOption.Against);

      const proposal = await daoVoting.getProposal(1);
      expect(proposal.againstVotes).to.equal(BASE_STAKE);
    });

    it("should allow voting Abstain", async function () {
      await daoVoting.connect(voter1).castVote(1, VoteOption.Abstain);
      const vote = await daoVoting.getVote(1, voter1.address);
      expect(vote.option).to.equal(VoteOption.Abstain);

      const proposal = await daoVoting.getProposal(1);
      expect(proposal.abstainVotes).to.equal(BASE_STAKE);
    });

    it("should weight votes by staked amount and reputation", async function () {
      // 设置 voter1 的内部信誉分数为 20000（2倍权重）
      await daoVoting.connect(owner).setReputationScore(voter1.address, 20000);

      await daoVoting.connect(voter1).castVote(1, VoteOption.For);
      const vote = await daoVoting.getVote(1, voter1.address);
      const expectedWeight = (BASE_STAKE * 20000n) / 10000n;
      expect(vote.weight).to.equal(expectedWeight);
    });

    it("should accumulate votes from multiple voters", async function () {
      await daoVoting.connect(voter1).castVote(1, VoteOption.For);
      await daoVoting.connect(voter2).castVote(1, VoteOption.For);
      await daoVoting.connect(voter3).castVote(1, VoteOption.Against);

      const proposal = await daoVoting.getProposal(1);
      expect(proposal.forVotes).to.equal(BASE_STAKE * 2n);
      expect(proposal.againstVotes).to.equal(BASE_STAKE);
    });

    it("should emit VoteCast event", async function () {
      await expect(daoVoting.connect(voter1).castVote(1, VoteOption.For))
        .to.emit(daoVoting, "VoteCast")
        .withArgs(1, voter1.address, VoteOption.For, BASE_STAKE);
    });

    it("should revert when voting on non-existent proposal", async function () {
      await expect(
        daoVoting.connect(voter1).castVote(999, VoteOption.For)
      ).to.be.revertedWithCustomError(daoVoting, "ProposalNotFound");
    });
  });

  /*//////////////////////////////////////////////////////////////
                          3. 提案执行测试
  //////////////////////////////////////////////////////////////*/

  describe("Proposal Execution", function () {
    it("should execute a successful proposal after voting period ends", async function () {
      const proposalId = await createSampleProposal(proposer, PROPOSAL_STAKE, 86400);

      // 投票：足够票数超过 quorum
      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);
      await daoVoting.connect(voter2).castVote(proposalId, VoteOption.For);

      // 快进时间到投票期结束
      await time.increase(86401);

      const tx = await daoVoting.executeProposal(proposalId);
      await expect(tx)
        .to.emit(daoVoting, "ProposalExecuted")
        .withArgs(proposalId, owner.address, true);

      const proposal = await daoVoting.getProposal(proposalId);
      expect(proposal.status).to.equal(ProposalStatus.Executed);
      expect(proposal.executedAt).to.be.gt(0);
    });

    it("should return stake to proposer after successful execution", async function () {
      const proposalId = await createSampleProposal(proposer, PROPOSAL_STAKE, 86400);
      const balanceBefore = await resourceEconomy.balanceOf(proposer.address, ResourceType.GPU_HOUR);

      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);
      await daoVoting.connect(voter2).castVote(proposalId, VoteOption.For);

      await time.increase(86401);
      await daoVoting.executeProposal(proposalId);

      const balanceAfter = await resourceEconomy.balanceOf(proposer.address, ResourceType.GPU_HOUR);
      expect(balanceAfter).to.equal(balanceBefore + PROPOSAL_STAKE);
    });

    it("should mark proposal as Defeated if against votes >= for votes", async function () {
      const proposalId = await createSampleProposal(proposer, PROPOSAL_STAKE, 86400);

      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);
      await daoVoting.connect(voter2).castVote(proposalId, VoteOption.Against);
      await daoVoting.connect(voter3).castVote(proposalId, VoteOption.Against);

      await time.increase(86401);
      const tx = await daoVoting.executeProposal(proposalId);
      await expect(tx)
        .to.emit(daoVoting, "ProposalRejected")
        .withArgs(proposalId, BASE_STAKE, BASE_STAKE * 2n, "Majority against");

      const proposal = await daoVoting.getProposal(proposalId);
      expect(proposal.status).to.equal(ProposalStatus.Defeated);
    });

    it("should mark proposal as Defeated if quorum not reached", async function () {
      const proposalId = await createSampleProposal(proposer, PROPOSAL_STAKE, 86400);

      // 只投少量票，不足以达到 quorum (100 * 1e18)
      // 默认 BASE_STAKE = 200e18 > 100e18，所以这里需要创建一个小 stake 的用户
      const smallVoter = unauthorized; // 借用 unauthorized 作为小选民
      await mintAndStake(smallVoter, ethers.parseEther("10"));
      await daoVoting.connect(smallVoter).castVote(proposalId, VoteOption.For);

      await time.increase(86401);
      const tx = await daoVoting.executeProposal(proposalId);
      await expect(tx)
        .to.emit(daoVoting, "ProposalRejected")
        .withArgs(proposalId, ethers.parseEther("10"), 0n, "Quorum not reached");

      const proposal = await daoVoting.getProposal(proposalId);
      expect(proposal.status).to.equal(ProposalStatus.Defeated);
    });

    it("should revert if voting period has not ended", async function () {
      const proposalId = await createSampleProposal(proposer, PROPOSAL_STAKE, 86400);
      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);

      await expect(
        daoVoting.executeProposal(proposalId)
      ).to.be.revertedWithCustomError(daoVoting, "VotingPeriodNotStarted");
    });

    it("should revert if proposal already executed", async function () {
      const proposalId = await createSampleProposal(proposer, PROPOSAL_STAKE, 86400);
      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);
      await daoVoting.connect(voter2).castVote(proposalId, VoteOption.For);

      await time.increase(86401);
      await daoVoting.executeProposal(proposalId);

      await expect(
        daoVoting.executeProposal(proposalId)
      ).to.be.revertedWithCustomError(daoVoting, "ExecutionConditionsNotMet");
    });
  });

  /*//////////////////////////////////////////////////////////////
                          4. 提案取消测试
  //////////////////////////////////////////////////////////////*/

  describe("Proposal Cancellation", function () {
    it("should allow proposer to cancel their own proposal", async function () {
      const proposalId = await createSampleProposal(proposer);
      await daoVoting.connect(proposer).cancelProposal(proposalId);

      const proposal = await daoVoting.getProposal(proposalId);
      expect(proposal.status).to.equal(ProposalStatus.Canceled);
    });

    it("should allow owner to cancel any proposal", async function () {
      const proposalId = await createSampleProposal(proposer);
      await daoVoting.connect(owner).cancelProposal(proposalId);

      const proposal = await daoVoting.getProposal(proposalId);
      expect(proposal.status).to.equal(ProposalStatus.Canceled);
    });

    it("should return stake to proposer upon cancellation", async function () {
      const proposalId = await createSampleProposal(proposer);
      const balanceBefore = await resourceEconomy.balanceOf(proposer.address, ResourceType.GPU_HOUR);

      await daoVoting.connect(proposer).cancelProposal(proposalId);

      const balanceAfter = await resourceEconomy.balanceOf(proposer.address, ResourceType.GPU_HOUR);
      expect(balanceAfter).to.equal(balanceBefore + PROPOSAL_STAKE);
    });

    it("should revert when unauthorized user tries to cancel", async function () {
      const proposalId = await createSampleProposal(proposer);
      await expect(
        daoVoting.connect(unauthorized).cancelProposal(proposalId)
      ).to.be.revertedWith("Unauthorized: not proposer or owner");
    });

    it("should revert when trying to cancel an already executed proposal", async function () {
      const proposalId = await createSampleProposal(proposer, PROPOSAL_STAKE, 86400);
      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);
      await daoVoting.connect(voter2).castVote(proposalId, VoteOption.For);

      await time.increase(86401);
      await daoVoting.executeProposal(proposalId);

      await expect(
        daoVoting.connect(proposer).cancelProposal(proposalId)
      ).to.be.revertedWithCustomError(daoVoting, "ExecutionConditionsNotMet");
    });

    it("should revert when trying to cancel an already canceled proposal", async function () {
      const proposalId = await createSampleProposal(proposer);
      await daoVoting.connect(proposer).cancelProposal(proposalId);

      await expect(
        daoVoting.connect(proposer).cancelProposal(proposalId)
      ).to.be.revertedWithCustomError(daoVoting, "ExecutionConditionsNotMet");
    });
  });

  /*//////////////////////////////////////////////////////////////
                          5. 查询函数测试
  //////////////////////////////////////////////////////////////*/

  describe("Query Functions", function () {
    it("getProposal should return correct proposal data", async function () {
      const proposalId = await createSampleProposal(proposer);
      const proposal = await daoVoting.getProposal(proposalId);

      expect(proposal.id).to.equal(proposalId);
      expect(proposal.proposer).to.equal(proposer.address);
      expect(proposal.title).to.equal("Test Proposal");
      expect(proposal.status).to.equal(ProposalStatus.Active);
    });

    it("getProposal should revert for non-existent proposal", async function () {
      await expect(daoVoting.getProposal(0))
        .to.be.revertedWithCustomError(daoVoting, "ProposalNotFound");
      await expect(daoVoting.getProposal(999))
        .to.be.revertedWithCustomError(daoVoting, "ProposalNotFound");
    });

    it("getVote should return correct vote data", async function () {
      const proposalId = await createSampleProposal(proposer);
      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);

      const vote = await daoVoting.getVote(proposalId, voter1.address);
      expect(vote.voter).to.equal(voter1.address);
      expect(vote.option).to.equal(VoteOption.For);
      expect(vote.weight).to.equal(BASE_STAKE);
      expect(vote.timestamp).to.be.gt(0);
    });

    it("getVote should return empty vote for non-voter", async function () {
      const proposalId = await createSampleProposal(proposer);
      const vote = await daoVoting.getVote(proposalId, voter1.address);
      expect(vote.voter).to.equal(ethers.ZeroAddress);
      expect(vote.weight).to.equal(0);
    });

    it("hasVoted should return true after voting", async function () {
      const proposalId = await createSampleProposal(proposer);
      expect(await daoVoting.hasVoted(proposalId, voter1.address)).to.equal(false);

      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);
      expect(await daoVoting.hasVoted(proposalId, voter1.address)).to.equal(true);
    });

    it("proposalCount should increase with each new proposal", async function () {
      expect(await daoVoting.proposalCount()).to.equal(0);
      await createSampleProposal(proposer);
      expect(await daoVoting.proposalCount()).to.equal(1);
      await createSampleProposal(voter1);
      expect(await daoVoting.proposalCount()).to.equal(2);
    });

    it("computeVotingWeight should reflect staked resources", async function () {
      // voter1 已 stake BASE_STAKE
      expect(await daoVoting.computeVotingWeight(voter1.address)).to.equal(BASE_STAKE);

      // 再 stake 一些
      await resourceEconomy.mint(voter1.address, ResourceType.GPU_HOUR, ethers.parseEther("500"), "extra");
      await resourceEconomy.connect(voter1).stake(ResourceType.GPU_HOUR, ethers.parseEther("500"), 0);
      expect(await daoVoting.computeVotingWeight(voter1.address)).to.equal(BASE_STAKE + ethers.parseEther("500"));
    });
  });

  /*//////////////////////////////////////////////////////////////
                          6. 权限检查测试
  //////////////////////////////////////////////////////////////*/

  describe("Authorization Checks", function () {
    it("should allow only owner to set reputation contract", async function () {
      const mockReputation = voter3.address;
      await daoVoting.connect(owner).setReputationContract(mockReputation);
      expect(await daoVoting.reputationContract()).to.equal(mockReputation);

      await expect(
        daoVoting.connect(unauthorized).setReputationContract(ethers.ZeroAddress)
      ).to.be.revertedWithCustomError(daoVoting, "OwnableUnauthorizedAccount");
    });

    it("should allow only owner to set resource economy contract", async function () {
      const newResourceEconomy = voter3.address;
      await daoVoting.connect(owner).setResourceEconomy(newResourceEconomy);
      // 读取方式：通过 resourceEconomy() 自动生成的 getter
      // 注意：setResourceEconomy 接收 IResourceEconomy，Solidity 会自动处理地址
      expect(await daoVoting.resourceEconomy()).to.equal(newResourceEconomy);

      await expect(
        daoVoting.connect(unauthorized).setResourceEconomy(ethers.ZeroAddress)
      ).to.be.revertedWithCustomError(daoVoting, "OwnableUnauthorizedAccount");
    });

    it("should allow only owner to set reputation score", async function () {
      await daoVoting.connect(owner).setReputationScore(voter1.address, 15000);
      expect(await daoVoting.reputationScores(voter1.address)).to.equal(15000);

      await expect(
        daoVoting.connect(unauthorized).setReputationScore(voter1.address, 1000)
      ).to.be.revertedWithCustomError(daoVoting, "OwnableUnauthorizedAccount");
    });

    it("should allow only proposer or owner to cancel", async function () {
      const proposalId = await createSampleProposal(proposer);

      // proposer 可以取消
      await expect(daoVoting.connect(proposer).cancelProposal(proposalId)).to.not.be.reverted;

      const proposalId2 = await createSampleProposal(voter1);
      // owner 可以取消
      await expect(daoVoting.connect(owner).cancelProposal(proposalId2)).to.not.be.reverted;

      const proposalId3 = await createSampleProposal(voter2);
      // unauthorized 不能取消
      await expect(
        daoVoting.connect(unauthorized).cancelProposal(proposalId3)
      ).to.be.revertedWith("Unauthorized: not proposer or owner");
    });

    it("should allow ownership transfer via Ownable2Step", async function () {
      await daoVoting.connect(owner).transferOwnership(voter1.address);
      expect(await daoVoting.pendingOwner()).to.equal(voter1.address);

      await daoVoting.connect(voter1).acceptOwnership();
      expect(await daoVoting.owner()).to.equal(voter1.address);
    });
  });

  /*//////////////////////////////////////////////////////////////
                          7. 边界情况测试
  //////////////////////////////////////////////////////////////*/

  describe("Edge Cases", function () {
    it("should revert on double voting", async function () {
      const proposalId = await createSampleProposal(proposer);
      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);

      await expect(
        daoVoting.connect(voter1).castVote(proposalId, VoteOption.Against)
      ).to.be.revertedWithCustomError(daoVoting, "AlreadyVoted");
    });

    it("should revert when voting after execution", async function () {
      const proposalId = await createSampleProposal(proposer, PROPOSAL_STAKE, 86400);
      await daoVoting.connect(voter1).castVote(proposalId, VoteOption.For);
      await daoVoting.connect(voter2).castVote(proposalId, VoteOption.For);

      await time.increase(86401);
      await daoVoting.executeProposal(proposalId);

      await expect(
        daoVoting.connect(voter3).castVote(proposalId, VoteOption.For)
      ).to.be.revertedWithCustomError(daoVoting, "VotingNotActive");
    });

    it("should revert when voting without stake (zero weight)", async function () {
      const proposalId = await createSampleProposal(proposer);

      await expect(
        daoVoting.connect(unauthorized).castVote(proposalId, VoteOption.For)
      ).to.be.revertedWithCustomError(daoVoting, "QuorumNotReached");
    });

    it("should revert when voting before start time (if any delay)", async function () {
      // 当前合约中 startTime = block.timestamp，所以不存在投票前的问题
      // 但测试一下 voting period ended 的情况
      const proposalId = await createSampleProposal(proposer, PROPOSAL_STAKE, 86400);
      await time.increase(86401);

      await expect(
        daoVoting.connect(voter1).castVote(proposalId, VoteOption.For)
      ).to.be.revertedWithCustomError(daoVoting, "VotingPeriodEnded");
    });

    it("should revert when voting on canceled proposal", async function () {
      const proposalId = await createSampleProposal(proposer);
      await daoVoting.connect(proposer).cancelProposal(proposalId);

      await expect(
        daoVoting.connect(voter1).castVote(proposalId, VoteOption.For)
      ).to.be.revertedWithCustomError(daoVoting, "VotingNotActive");
    });

    it("should handle proposal with calldata execution", async function () {
      // 部署一个 mock 目标合约
      const MockTarget = await ethers.getContractFactory("ResourceEconomy");
      const mockTarget = await MockTarget.deploy(await daoVoting.getAddress());
      await mockTarget.waitForDeployment();

      // 构造 setAuthorizedContract 的 calldata
      const callData = mockTarget.interface.encodeFunctionData("setAuthorizedContract", [voter1.address, true]);

      const proposalId = await createSampleProposal(proposer, PROPOSAL_STAKE, 86400);
      // 这里 createSampleProposal 不支持自定义 target，直接重新创建
      await daoVoting.connect(proposer).createProposal(
        "Execute Proposal",
        "With target",
        ProposalType.Custom,
        await mockTarget.getAddress(),
        callData,
        PROPOSAL_STAKE,
        86400
      );
      const execProposalId = await daoVoting.proposalCount();

      await daoVoting.connect(voter1).castVote(execProposalId, VoteOption.For);
      await daoVoting.connect(voter2).castVote(execProposalId, VoteOption.For);

      await time.increase(86401);
      await daoVoting.executeProposal(execProposalId);

      const proposal = await daoVoting.getProposal(execProposalId);
      expect(proposal.status).to.equal(ProposalStatus.Executed);
    });

    it("should correctly compute voting weight across multiple resource types", async function () {
      // 给 voter1 在不同资源类型上质押
      await resourceEconomy.mint(voter1.address, ResourceType.API_CREDIT, ethers.parseEther("100"), "multi");
      await resourceEconomy.connect(voter1).stake(ResourceType.API_CREDIT, ethers.parseEther("100"), 0);

      await resourceEconomy.mint(voter1.address, ResourceType.GPU_STORAGE, ethers.parseEther("50"), "multi");
      await resourceEconomy.connect(voter1).stake(ResourceType.GPU_STORAGE, ethers.parseEther("50"), 0);

      const weight = await daoVoting.computeVotingWeight(voter1.address);
      // BASE_STAKE (GPU_HOUR) + 100 (API_CREDIT) + 50 (GPU_STORAGE)
      expect(weight).to.equal(BASE_STAKE + ethers.parseEther("100") + ethers.parseEther("50"));
    });

    it("should handle multiple proposals independently", async function () {
      const p1 = await createSampleProposal(proposer, PROPOSAL_STAKE, 86400);
      const p2 = await createSampleProposal(voter1, PROPOSAL_STAKE, 86400);

      await daoVoting.connect(voter1).castVote(p1, VoteOption.For);
      await daoVoting.connect(voter2).castVote(p2, VoteOption.Against);

      expect(await daoVoting.hasVoted(p1, voter1.address)).to.equal(true);
      expect(await daoVoting.hasVoted(p2, voter1.address)).to.equal(false);
      expect(await daoVoting.hasVoted(p2, voter2.address)).to.equal(true);

      const proposal1 = await daoVoting.getProposal(p1);
      const proposal2 = await daoVoting.getProposal(p2);
      expect(proposal1.forVotes).to.equal(BASE_STAKE);
      expect(proposal2.againstVotes).to.equal(BASE_STAKE);
    });
  });
});
