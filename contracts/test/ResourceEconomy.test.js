const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("ResourceEconomy", function () {
  let resourceEconomy;
  let owner, user1, user2, authorizedContract;

  const ResourceType = {
    GPU_HOUR: 0,
    API_CREDIT: 1,
    TOOL_SUBSCRIPTION: 2,
    GPU_STORAGE: 3,
  };

  beforeEach(async function () {
    [owner, user1, user2, authorizedContract] = await ethers.getSigners();

    const ResourceEconomy = await ethers.getContractFactory("ResourceEconomy");
    resourceEconomy = await ResourceEconomy.deploy(owner.address);
    await resourceEconomy.waitForDeployment();
  });

  describe("Mint & Burn (Owner is authorized)", function () {
    it("should allow owner to mint resources to a user", async function () {
      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 1000, "test mint");
      expect(await resourceEconomy.balanceOf(user1.address, ResourceType.GPU_HOUR)).to.equal(1000);
    });

    it("should allow owner to burn resources from a user", async function () {
      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 1000, "test mint");
      await resourceEconomy.burn(user1.address, ResourceType.GPU_HOUR, 300, "test burn");
      expect(await resourceEconomy.balanceOf(user1.address, ResourceType.GPU_HOUR)).to.equal(700);
      expect(await resourceEconomy.totalBurned(ResourceType.GPU_HOUR)).to.equal(300);
    });

    it("should reject non-owner mint", async function () {
      await expect(
        resourceEconomy.connect(user1).mint(user2.address, ResourceType.GPU_HOUR, 100, "hack")
      ).to.be.revertedWithCustomError(resourceEconomy, "UnauthorizedCaller");
    });

    it("should reject non-owner burn", async function () {
      await expect(
        resourceEconomy.connect(user1).burn(user2.address, ResourceType.GPU_HOUR, 100, "hack")
      ).to.be.revertedWithCustomError(resourceEconomy, "UnauthorizedCaller");
    });
  });

  describe("Stake & Unstake", function () {
    it("should allow user to stake resources", async function () {
      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 5000, "initial");

      await resourceEconomy.connect(user1).stake(ResourceType.GPU_HOUR, 1000, 0);
      const info = await resourceEconomy.stakeInfo(user1.address, ResourceType.GPU_HOUR);
      expect(info.stakedAmount).to.equal(1000);
      expect(info.lockedAmount).to.equal(1000); // all staked becomes locked
      expect(await resourceEconomy.balanceOf(user1.address, ResourceType.GPU_HOUR)).to.equal(4000);
    });

    it("should allow user to unstake resources", async function () {
      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 5000, "initial");
      await resourceEconomy.connect(user1).stake(ResourceType.GPU_HOUR, 1000, 0);

      await resourceEconomy.connect(user1).unstake(ResourceType.GPU_HOUR, 500);
      const info = await resourceEconomy.stakeInfo(user1.address, ResourceType.GPU_HOUR);
      expect(info.stakedAmount).to.equal(500);
      expect(await resourceEconomy.balanceOf(user1.address, ResourceType.GPU_HOUR)).to.equal(4500);
    });

    it("should enforce lock duration on unstake", async function () {
      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 5000, "initial");
      await resourceEconomy.connect(user1).stake(ResourceType.GPU_HOUR, 1000, 86400); // 1 day lock

      await expect(
        resourceEconomy.connect(user1).unstake(ResourceType.GPU_HOUR, 1000)
      ).to.be.reverted;

      await time.increase(86401);
      await resourceEconomy.connect(user1).unstake(ResourceType.GPU_HOUR, 1000);
      expect(await resourceEconomy.balanceOf(user1.address, ResourceType.GPU_HOUR)).to.equal(5000);
    });

    it("should reject unstake more than staked", async function () {
      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 5000, "initial");
      await resourceEconomy.connect(user1).stake(ResourceType.GPU_HOUR, 1000, 0);

      await expect(
        resourceEconomy.connect(user1).unstake(ResourceType.GPU_HOUR, 2000)
      ).to.be.reverted;
    });
  });

  describe("Authorized Contract Operations", function () {
    beforeEach(async function () {
      await resourceEconomy.setAuthorizedContract(authorizedContract.address, true);
    });

    it("should allow authorized contract to protocolTransfer", async function () {
      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 1000, "initial");

      await resourceEconomy
        .connect(authorizedContract)
        .protocolTransfer(user1.address, user2.address, ResourceType.GPU_HOUR, 300, "fee");

      expect(await resourceEconomy.balanceOf(user1.address, ResourceType.GPU_HOUR)).to.equal(700);
      expect(await resourceEconomy.balanceOf(user2.address, ResourceType.GPU_HOUR)).to.equal(300);
    });

    it("should reject unauthorized contract protocolTransfer", async function () {
      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 1000, "initial");

      await expect(
        resourceEconomy
          .connect(user2)
          .protocolTransfer(user1.address, user2.address, ResourceType.GPU_HOUR, 300, "hack")
      ).to.be.reverted;
    });

    it("should allow authorized contract to distributeMatchFee", async function () {
      // distributeMatchFee deducts from caller's balance, so mint to the authorized contract first
      await resourceEconomy.mint(authorizedContract.address, ResourceType.GPU_HOUR, 10000, "initial");

      await resourceEconomy
        .connect(authorizedContract)
        .distributeMatchFee(ethers.encodeBytes32String("match1"), ResourceType.GPU_HOUR, 1000);

      expect(await resourceEconomy.totalBurned(ResourceType.GPU_HOUR)).to.equal(300); // 30%
      expect(await resourceEconomy.treasuryBalance(ResourceType.GPU_HOUR)).to.equal(400); // 40%
      // 30% evaluators = 300
      // caller balance = 10000 - 1000 = 9000
      expect(await resourceEconomy.balanceOf(authorizedContract.address, ResourceType.GPU_HOUR)).to.equal(9000);
    });
  });

  describe("Query Functions", function () {
    it("should return correct balance", async function () {
      expect(await resourceEconomy.balanceOf(user1.address, ResourceType.GPU_HOUR)).to.equal(0);
      await resourceEconomy.mint(user1.address, ResourceType.GPU_HOUR, 500, "test");
      expect(await resourceEconomy.balanceOf(user1.address, ResourceType.GPU_HOUR)).to.equal(500);
    });

    it("should return correct stake info", async function () {
      const info = await resourceEconomy.stakeInfo(user1.address, ResourceType.GPU_HOUR);
      expect(info.stakedAmount).to.equal(0);
      expect(info.lockedAmount).to.equal(0);
      expect(info.unlockTime).to.equal(0);
    });
  });
});
