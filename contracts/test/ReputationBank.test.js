const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("ReputationBank", function () {
  let reputationBank;
  let owner, evaluator, user, other;

  // Grade thresholds
  const TIER_S_THRESHOLD = 9000;
  const TIER_A_THRESHOLD = 7500;
  const TIER_B_THRESHOLD = 6000;
  const TIER_C_THRESHOLD = 4000;
  const SCORE_PRECISION = 10000;

  // Enum mapping: S=0, A=1, B=2, C=3, D=4
  const Tier = {
    S: 0,
    A: 1,
    B: 2,
    C: 3,
    D: 4,
  };

  beforeEach(async function () {
    [owner, evaluator, user, other] = await ethers.getSigners();
    const ReputationBank = await ethers.getContractFactory("ReputationBank");
    reputationBank = await ReputationBank.deploy();
    await reputationBank.waitForDeployment();
  });

  /*//////////////////////////////////////////////////////////////
                              Deployment
  //////////////////////////////////////////////////////////////*/

  describe("Deployment", function () {
    it("should set deployer as owner", async function () {
      expect(await reputationBank.owner()).to.equal(owner.address);
    });

    it("should have correct initial weight constants", async function () {
      expect(await reputationBank.WEIGHT_CONTRACT()).to.equal(50);
      expect(await reputationBank.WEIGHT_ENDORSEMENT()).to.equal(30);
      expect(await reputationBank.WEIGHT_DISPUTE()).to.equal(20);
      expect(await reputationBank.TOTAL_WEIGHT()).to.equal(100);
    });
  });

  /*//////////////////////////////////////////////////////////////
                      Evaluator Approval
  //////////////////////////////////////////////////////////////*/

  describe("Evaluator Approval (approveEvaluator)", function () {
    it("should allow owner to approve an evaluator", async function () {
      const tx = await reputationBank.approveEvaluator(evaluator.address);
      await expect(tx)
        .to.emit(reputationBank, "EvaluatorApproved")
        .withArgs(evaluator.address, owner.address);
      expect(await reputationBank.approvedEvaluators(evaluator.address)).to.equal(true);
      expect(await reputationBank.isApprovedEvaluator(evaluator.address)).to.equal(true);
    });

    it("should reject non-owner from approving evaluator (onlyOwner)", async function () {
      await expect(
        reputationBank.connect(other).approveEvaluator(evaluator.address)
      )
        .to.be.revertedWithCustomError(reputationBank, "NotApprovedEvaluator")
        .withArgs(other.address);
    });

    it("should reject approving an already approved evaluator", async function () {
      await reputationBank.approveEvaluator(evaluator.address);
      await expect(
        reputationBank.approveEvaluator(evaluator.address)
      )
        .to.be.revertedWithCustomError(reputationBank, "AlreadyEvaluator")
        .withArgs(evaluator.address);
    });

    it("should treat owner as approved evaluator", async function () {
      expect(await reputationBank.isApprovedEvaluator(owner.address)).to.equal(true);
    });
  });

  /*//////////////////////////////////////////////////////////////
                      Evaluator Revocation
  //////////////////////////////////////////////////////////////*/

  describe("Evaluator Revocation (revokeEvaluator)", function () {
    beforeEach(async function () {
      await reputationBank.approveEvaluator(evaluator.address);
    });

    it("should allow owner to revoke an evaluator", async function () {
      const tx = await reputationBank.revokeEvaluator(evaluator.address);
      await expect(tx)
        .to.emit(reputationBank, "EvaluatorRevoked")
        .withArgs(evaluator.address, owner.address);
      expect(await reputationBank.approvedEvaluators(evaluator.address)).to.equal(false);
      expect(await reputationBank.isApprovedEvaluator(evaluator.address)).to.equal(false);
    });

    it("should reject non-owner from revoking evaluator", async function () {
      await expect(
        reputationBank.connect(other).revokeEvaluator(evaluator.address)
      )
        .to.be.revertedWithCustomError(reputationBank, "NotApprovedEvaluator")
        .withArgs(other.address);
    });

    it("should reject revoking a non-evaluator", async function () {
      await expect(
        reputationBank.revokeEvaluator(other.address)
      )
        .to.be.revertedWithCustomError(reputationBank, "NotEvaluator")
        .withArgs(other.address);
    });
  });

  /*//////////////////////////////////////////////////////////////
                      Reputation Computation
  //////////////////////////////////////////////////////////////*/

  describe("Reputation Computation (computeScore / previewReputation)", function () {
    it("should compute weighted score correctly", async function () {
      const contractScore = 8000;
      const endorsementScore = 7000;
      const disputeScore = 6000;
      const expected = (8000 * 50 + 7000 * 30 + 6000 * 20) / 100; // 7300

      const result = await reputationBank.previewReputation(
        contractScore,
        endorsementScore,
        disputeScore
      );
      expect(result.totalScore).to.equal(expected);
      expect(result.tier).to.equal(Tier.B); // 7300 < 7500, tier B
    });

    it("should compute max score as 10000 with S tier", async function () {
      const result = await reputationBank.previewReputation(10000, 10000, 10000);
      expect(result.totalScore).to.equal(10000);
      expect(result.tier).to.equal(Tier.S);
    });

    it("should compute min score as 0 with D tier", async function () {
      const result = await reputationBank.previewReputation(0, 0, 0);
      expect(result.totalScore).to.equal(0);
      expect(result.tier).to.equal(Tier.D);
    });

    it("should round down on integer division", async function () {
      // (1*50 + 1*30 + 1*20) / 100 = 100/100 = 1
      const result = await reputationBank.previewReputation(1, 1, 1);
      expect(result.totalScore).to.equal(1);
    });
  });

  /*//////////////////////////////////////////////////////////////
                        Grade Retrieval
  //////////////////////////////////////////////////////////////*/

  describe("Grade Retrieval (getGrade / previewTier & getReputationTier)", function () {
    it("should return S for score >= 9000", async function () {
      expect(await reputationBank.previewTier(9000)).to.equal(Tier.S);
      expect(await reputationBank.previewTier(10000)).to.equal(Tier.S);
    });

    it("should return A for score >= 7500 and < 9000", async function () {
      expect(await reputationBank.previewTier(7500)).to.equal(Tier.A);
      expect(await reputationBank.previewTier(8999)).to.equal(Tier.A);
    });

    it("should return B for score >= 6000 and < 7500", async function () {
      expect(await reputationBank.previewTier(6000)).to.equal(Tier.B);
      expect(await reputationBank.previewTier(7499)).to.equal(Tier.B);
    });

    it("should return C for score >= 4000 and < 6000", async function () {
      expect(await reputationBank.previewTier(4000)).to.equal(Tier.C);
      expect(await reputationBank.previewTier(5999)).to.equal(Tier.C);
    });

    it("should return D for score < 4000", async function () {
      expect(await reputationBank.previewTier(3999)).to.equal(Tier.D);
      expect(await reputationBank.previewTier(0)).to.equal(Tier.D);
    });

    it("should return correct tier after reputation update", async function () {
      await reputationBank.updateReputation(user.address, 8200, 8200, 8200);
      expect(await reputationBank.getReputationTier(user.address)).to.equal(Tier.A);
    });

    it("should revert getReputationTier for unknown user", async function () {
      await expect(
        reputationBank.getReputationTier(user.address)
      )
        .to.be.revertedWithCustomError(reputationBank, "ReputationNotFound")
        .withArgs(user.address);
    });
  });

  /*//////////////////////////////////////////////////////////////
                      Evaluation Submission
  //////////////////////////////////////////////////////////////*/

  describe("Evaluation Submission (evaluate / updateReputation)", function () {
    it("should allow owner to evaluate a new user", async function () {
      const tx = await reputationBank.updateReputation(user.address, 8000, 7000, 6000);
      const expectedScore = 7300;
      await expect(tx)
        .to.emit(reputationBank, "ReputationUpdated")
        .withArgs(user.address, 0, expectedScore, Tier.B);

      const rep = await reputationBank.getReputationScore(user.address);
      expect(rep.contractScore).to.equal(8000);
      expect(rep.endorsementScore).to.equal(7000);
      expect(rep.disputeScore).to.equal(6000);
      expect(rep.totalScore).to.equal(expectedScore);
      expect(rep.tier).to.equal(Tier.B);
      expect(await reputationBank.hasReputation(user.address)).to.equal(true);
    });

    it("should allow approved evaluator to evaluate a user", async function () {
      await reputationBank.approveEvaluator(evaluator.address);
      await reputationBank
        .connect(evaluator)
        .updateReputation(user.address, 9000, 9000, 9000);
      const rep = await reputationBank.getReputationScore(user.address);
      expect(rep.totalScore).to.equal(9000);
      expect(rep.tier).to.equal(Tier.S);
    });

    it("should update existing reputation correctly", async function () {
      await reputationBank.updateReputation(user.address, 8000, 7000, 6000);
      const tx = await reputationBank.updateReputation(user.address, 5000, 5000, 5000);
      const expectedScore = 5000;
      await expect(tx)
        .to.emit(reputationBank, "ReputationUpdated")
        .withArgs(user.address, 7300, expectedScore, Tier.C);

      const rep = await reputationBank.getReputationScore(user.address);
      expect(rep.totalScore).to.equal(expectedScore);
      expect(rep.tier).to.equal(Tier.C);
    });

    it("should reject evaluation from non-approved non-owner", async function () {
      await expect(
        reputationBank.connect(other).updateReputation(user.address, 5000, 5000, 5000)
      )
        .to.be.revertedWithCustomError(reputationBank, "NotApprovedEvaluator")
        .withArgs(other.address);
    });

    it("should reject contract score out of range", async function () {
      await expect(
        reputationBank.updateReputation(user.address, 10001, 5000, 5000)
      )
        .to.be.revertedWithCustomError(reputationBank, "ScoreOutOfRange")
        .withArgs(10001);
    });

    it("should reject endorsement score out of range", async function () {
      await expect(
        reputationBank.updateReputation(user.address, 5000, 10001, 5000)
      )
        .to.be.revertedWithCustomError(reputationBank, "ScoreOutOfRange")
        .withArgs(10001);
    });

    it("should reject dispute score out of range", async function () {
      await expect(
        reputationBank.updateReputation(user.address, 5000, 5000, 10001)
      )
        .to.be.revertedWithCustomError(reputationBank, "ScoreOutOfRange")
        .withArgs(10001);
    });
  });

  /*//////////////////////////////////////////////////////////////
                        Dispute Handling
  //////////////////////////////////////////////////////////////*/

  describe("Dispute Handling (dispute / applySlash)", function () {
    beforeEach(async function () {
      await reputationBank.updateReputation(user.address, 8000, 7000, 6000);
    });

    it("should allow owner to apply slash", async function () {
      const slashAmount = 1000;
      const reason = "Missed deadline";
      const tx = await reputationBank.applySlash(user.address, slashAmount, reason);
      await expect(tx)
        .to.emit(reputationBank, "SlashApplied")
        .withArgs(user.address, slashAmount, reason, owner.address);
      await expect(tx)
        .to.emit(reputationBank, "ReputationUpdated")
        .withArgs(user.address, 7300, 6300, Tier.B);

      const rep = await reputationBank.getReputationScore(user.address);
      expect(rep.totalScore).to.equal(6300);
      expect(rep.tier).to.equal(Tier.B);
      expect(rep.slashCount).to.equal(1);
    });

    it("should allow approved evaluator to apply slash", async function () {
      await reputationBank.approveEvaluator(evaluator.address);
      await reputationBank
        .connect(evaluator)
        .applySlash(user.address, 500, "Quality issue");
      const rep = await reputationBank.getReputationScore(user.address);
      expect(rep.totalScore).to.equal(6800);
      expect(rep.slashCount).to.equal(1);
    });

    it("should floor score at 0 when slash exceeds score", async function () {
      await reputationBank.applySlash(user.address, 10000, "Severe violation");
      const rep = await reputationBank.getReputationScore(user.address);
      expect(rep.totalScore).to.equal(0);
      expect(rep.tier).to.equal(Tier.D);
    });

    it("should reject slash for user without reputation", async function () {
      await expect(
        reputationBank.applySlash(other.address, 100, "No rep")
      )
        .to.be.revertedWithCustomError(reputationBank, "ReputationNotFound")
        .withArgs(other.address);
    });

    it("should reject slash from unauthorized account", async function () {
      await expect(
        reputationBank.connect(other).applySlash(user.address, 100, "Unauthorized")
      )
        .to.be.revertedWithCustomError(reputationBank, "NotApprovedEvaluator")
        .withArgs(other.address);
    });

    it("should enforce slash cooldown of 30 days", async function () {
      await reputationBank.applySlash(user.address, 1000, "First slash");
      await expect(
        reputationBank.applySlash(user.address, 500, "Too soon")
      ).to.be.revertedWithCustomError(reputationBank, "SlashCooldownActive");

      await time.increase(30 * 24 * 60 * 60);
      await reputationBank.applySlash(user.address, 500, "After cooldown");
      const rep = await reputationBank.getReputationScore(user.address);
      expect(rep.slashCount).to.equal(2);
    });
  });

  /*//////////////////////////////////////////////////////////////
                        Weight Constants
  //////////////////////////////////////////////////////////////*/

  describe("Weight Constants (setWeights)", function () {
    // Note: The ReputationBank contract uses immutable constant weights.
    // There is no setWeights function; weights are hardcoded at compile time.
    // This section verifies the weights are correctly applied.

    it("should use 50% contract weight", async function () {
      const result = await reputationBank.previewReputation(10000, 0, 0);
      expect(result.totalScore).to.equal(5000);
    });

    it("should use 30% endorsement weight", async function () {
      const result = await reputationBank.previewReputation(0, 10000, 0);
      expect(result.totalScore).to.equal(3000);
    });

    it("should use 20% dispute weight", async function () {
      const result = await reputationBank.previewReputation(0, 0, 10000);
      expect(result.totalScore).to.equal(2000);
    });

    it("should sum weights to 100", async function () {
      const w1 = await reputationBank.WEIGHT_CONTRACT();
      const w2 = await reputationBank.WEIGHT_ENDORSEMENT();
      const w3 = await reputationBank.WEIGHT_DISPUTE();
      const total = await reputationBank.TOTAL_WEIGHT();
      expect(w1 + w2 + w3).to.equal(total);
    });
  });

  /*//////////////////////////////////////////////////////////////
                        Query Functions
  //////////////////////////////////////////////////////////////*/

  describe("Query Functions", function () {
    beforeEach(async function () {
      await reputationBank.updateReputation(user.address, 8000, 7000, 6000);
      await reputationBank.applySlash(user.address, 300, "Minor delay");
    });

    it("getReputationScore should return full reputation struct", async function () {
      const rep = await reputationBank.getReputationScore(user.address);
      expect(rep.contractScore).to.equal(8000);
      expect(rep.endorsementScore).to.equal(7000);
      expect(rep.disputeScore).to.equal(6000);
      expect(rep.totalScore).to.equal(7000); // 7300 - 300
      expect(rep.tier).to.equal(Tier.B); // 7000 < 7500
      expect(rep.slashCount).to.equal(1);
      expect(rep.lastSlashTime).to.be.gt(0);
    });

    it("getReputationScore should revert for unknown user", async function () {
      await expect(
        reputationBank.getReputationScore(other.address)
      )
        .to.be.revertedWithCustomError(reputationBank, "ReputationNotFound")
        .withArgs(other.address);
    });

    it("getReputationTier should return correct tier", async function () {
      expect(await reputationBank.getReputationTier(user.address)).to.equal(Tier.B); // 7000 < 7500
    });

    it("getSlashRecords should return slash history", async function () {
      const records = await reputationBank.getSlashRecords(user.address);
      expect(records.length).to.equal(1);
      expect(records[0].amount).to.equal(300);
      expect(records[0].reason).to.equal("Minor delay");
      expect(records[0].appliedBy).to.equal(owner.address);
      expect(records[0].timestamp).to.be.gt(0);
    });

    it("getSlashRecords should return empty array for user with no slashes", async function () {
      await reputationBank.updateReputation(other.address, 5000, 5000, 5000);
      const records = await reputationBank.getSlashRecords(other.address);
      expect(records.length).to.equal(0);
    });

    it("getSlashCount should return correct count", async function () {
      expect(await reputationBank.getSlashCount(user.address)).to.equal(1);
    });

    it("getSlashCount should revert for unknown user", async function () {
      await expect(
        reputationBank.getSlashCount(other.address)
      )
        .to.be.revertedWithCustomError(reputationBank, "ReputationNotFound")
        .withArgs(other.address);
    });

    it("isApprovedEvaluator should return true for owner", async function () {
      expect(await reputationBank.isApprovedEvaluator(owner.address)).to.equal(true);
    });

    it("isApprovedEvaluator should return true for approved evaluator", async function () {
      await reputationBank.approveEvaluator(evaluator.address);
      expect(await reputationBank.isApprovedEvaluator(evaluator.address)).to.equal(true);
    });

    it("isApprovedEvaluator should return false for regular user", async function () {
      expect(await reputationBank.isApprovedEvaluator(other.address)).to.equal(false);
    });

    it("hasReputation should return true for evaluated user", async function () {
      expect(await reputationBank.hasReputation(user.address)).to.equal(true);
    });

    it("hasReputation should return false for unknown user", async function () {
      expect(await reputationBank.hasReputation(other.address)).to.equal(false);
    });

    it("owner should return contract owner address", async function () {
      expect(await reputationBank.owner()).to.equal(owner.address);
    });
  });

  /*//////////////////////////////////////////////////////////////
                      Reputation Recovery
  //////////////////////////////////////////////////////////////*/

  describe("Reputation Recovery (recoverReputation)", function () {
    beforeEach(async function () {
      await reputationBank.updateReputation(user.address, 5000, 5000, 5000);
      await reputationBank.applySlash(user.address, 2000, "Late delivery");
    });

    it("should recover reputation after 90 days", async function () {
      await time.increase(90 * 24 * 60 * 60);
      const tx = await reputationBank.recoverReputation(user.address);
      await expect(tx)
        .to.emit(reputationBank, "ReputationUpdated")
        .withArgs(user.address, 3000, 3500, Tier.D); // 3500 < 4000

      const rep = await reputationBank.getReputationScore(user.address);
      expect(rep.totalScore).to.equal(3500);
      expect(rep.tier).to.equal(Tier.D);
    });

    it("should cap recovery at SCORE_PRECISION", async function () {
      // First set score to max, then slash
      await reputationBank.updateReputation(user.address, 10000, 10000, 10000);
      // Wait for slash cooldown from beforeEach, then slash 500 -> 9500
      await time.increase(30 * 24 * 60 * 60 + 1);
      await reputationBank.applySlash(user.address, 500, "Minor");
      await time.increase(90 * 24 * 60 * 60);
      await reputationBank.recoverReputation(user.address);
      const rep = await reputationBank.getReputationScore(user.address);
      expect(rep.totalScore).to.equal(10000);
    });

    it("should reject recovery before 90 days", async function () {
      await time.increase(80 * 24 * 60 * 60);
      await expect(
        reputationBank.recoverReputation(user.address)
      )
        .to.be.revertedWithCustomError(reputationBank, "RecoveryNotAllowed")
        .withArgs(user.address);
    });

    it("should reject recovery for user without reputation", async function () {
      await expect(
        reputationBank.recoverReputation(other.address)
      )
        .to.be.revertedWithCustomError(reputationBank, "ReputationNotFound")
        .withArgs(other.address);
    });

    it("should reject recovery for user without slash history", async function () {
      await reputationBank.updateReputation(other.address, 5000, 5000, 5000);
      await expect(
        reputationBank.recoverReputation(other.address)
      )
        .to.be.revertedWithCustomError(reputationBank, "RecoveryNotAllowed")
        .withArgs(other.address);
    });

    it("should accumulate recovery over multiple periods", async function () {
      await time.increase(180 * 24 * 60 * 60);
      await reputationBank.recoverReputation(user.address);
      const rep = await reputationBank.getReputationScore(user.address);
      // 3000 + 2*500 = 4000 -> C tier
      expect(rep.totalScore).to.equal(4000);
      expect(rep.tier).to.equal(Tier.C);
    });
  });

  /*//////////////////////////////////////////////////////////////
                      Ownership Transfer
  //////////////////////////////////////////////////////////////*/

  describe("Ownership Transfer (transferOwnership)", function () {
    it("should allow owner to transfer ownership", async function () {
      await reputationBank.transferOwnership(other.address);
      expect(await reputationBank.owner()).to.equal(other.address);
    });

    it("should reject non-owner from transferring ownership", async function () {
      await expect(
        reputationBank.connect(other).transferOwnership(evaluator.address)
      )
        .to.be.revertedWithCustomError(reputationBank, "NotApprovedEvaluator")
        .withArgs(other.address);
    });

    it("should reject transfer to zero address", async function () {
      await expect(
        reputationBank.transferOwnership(ethers.ZeroAddress)
      )
        .to.be.revertedWithCustomError(reputationBank, "NotApprovedEvaluator")
        .withArgs(ethers.ZeroAddress);
    });
  });
});
