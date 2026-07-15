const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying contracts with account:", deployer.address);

  // 1. ResourceEconomy
  const ResourceEconomy = await ethers.getContractFactory("ResourceEconomy");
  const resourceEconomy = await ResourceEconomy.deploy(deployer.address);
  await resourceEconomy.waitForDeployment();
  const resourceEconomyAddr = await resourceEconomy.getAddress();
  console.log("ResourceEconomy deployed to:", resourceEconomyAddr);

  // 2. TalentRegistry
  const TalentRegistry = await ethers.getContractFactory("TalentRegistry");
  const talentRegistry = await TalentRegistry.deploy();
  await talentRegistry.waitForDeployment();
  const talentRegistryAddr = await talentRegistry.getAddress();
  console.log("TalentRegistry deployed to:", talentRegistryAddr);

  // 3. JobMarket
  const JobMarket = await ethers.getContractFactory("JobMarket");
  const jobMarket = await JobMarket.deploy(
    ethers.parseEther("0.01"), // minimumJobStake
    ethers.parseEther("0.005")  // minimumApplyStake
  );
  await jobMarket.waitForDeployment();
  const jobMarketAddr = await jobMarket.getAddress();
  console.log("JobMarket deployed to:", jobMarketAddr);

  // 4. ReputationBank
  const ReputationBank = await ethers.getContractFactory("ReputationBank");
  const reputationBank = await ReputationBank.deploy();
  await reputationBank.waitForDeployment();
  const reputationBankAddr = await reputationBank.getAddress();
  console.log("ReputationBank deployed to:", reputationBankAddr);

  // 5. EndorsementPool
  const EndorsementPool = await ethers.getContractFactory("EndorsementPool");
  const endorsementPool = await EndorsementPool.deploy();
  await endorsementPool.waitForDeployment();
  const endorsementPoolAddr = await endorsementPool.getAddress();
  console.log("EndorsementPool deployed to:", endorsementPoolAddr);

  // 6. TalentContract
  const TalentContract = await ethers.getContractFactory("TalentContract");
  const talentContract = await TalentContract.deploy(
    deployer.address,
    resourceEconomyAddr,
    deployer.address // arbitrator placeholder
  );
  await talentContract.waitForDeployment();
  const talentContractAddr = await talentContract.getAddress();
  console.log("TalentContract deployed to:", talentContractAddr);

  // 7. DAOVoting
  const DAOVoting = await ethers.getContractFactory("DAOVoting");
  const daoVoting = await DAOVoting.deploy(deployer.address, resourceEconomyAddr);
  await daoVoting.waitForDeployment();
  const daoVotingAddr = await daoVoting.getAddress();
  console.log("DAOVoting deployed to:", daoVotingAddr);

  // Setup contract authorizations
  console.log("\nSetting up contract authorizations...");

  // ResourceEconomy: authorize TalentContract and DAOVoting
  await (await resourceEconomy.setAuthorizedContract(talentContractAddr, true)).wait();
  await (await resourceEconomy.setAuthorizedContract(daoVotingAddr, true)).wait();
  console.log("ResourceEconomy: authorized TalentContract, DAOVoting");

  // DAOVoting: link ReputationBank as reputation contract
  await (await daoVoting.setReputationContract(reputationBankAddr)).wait();
  console.log("DAOVoting: reputationContract set to ReputationBank");

  // TalentRegistry: add deployer as authorized verifier (placeholder)
  await (await talentRegistry.setAuthorizedVerifier(deployer.address, true)).wait();
  console.log("TalentRegistry: deployer set as authorized verifier");

  // JobMarket: add deployer as authorized matcher (placeholder)
  await (await jobMarket.setAuthorizedMatcher(deployer.address, true)).wait();
  console.log("JobMarket: deployer set as authorized matcher");

  // ReputationBank: approve deployer as evaluator (placeholder)
  await (await reputationBank.approveEvaluator(deployer.address)).wait();
  console.log("ReputationBank: deployer approved as evaluator");

  // EndorsementPool: add deployer as verifier (placeholder)
  await (await endorsementPool.addVerifier(deployer.address)).wait();
  console.log("EndorsementPool: deployer added as verifier");

  // Save deployment info
  const deploymentInfo = {
    network: (await ethers.provider.getNetwork()).name,
    chainId: Number((await ethers.provider.getNetwork()).chainId),
    deployer: deployer.address,
    deployedAt: new Date().toISOString(),
    contracts: {
      ResourceEconomy: resourceEconomyAddr,
      TalentRegistry: talentRegistryAddr,
      JobMarket: jobMarketAddr,
      ReputationBank: reputationBankAddr,
      EndorsementPool: endorsementPoolAddr,
      TalentContract: talentContractAddr,
      DAOVoting: daoVotingAddr,
    },
  };

  const deploymentPath = path.join(__dirname, "..", "deployments.json");
  fs.writeFileSync(deploymentPath, JSON.stringify(deploymentInfo, null, 2));
  console.log("\nDeployment info saved to:", deploymentPath);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
