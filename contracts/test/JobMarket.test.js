const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("JobMarket", function () {
  let jobMarket;
  let owner, companyOwner, talent, matcher, unauthorized, other;

  const MINIMUM_JOB_STAKE = ethers.parseEther("0.01");
  const MINIMUM_APPLY_STAKE = ethers.parseEther("0.005");
  const OVER_JOB_STAKE = ethers.parseEther("0.02");
  const OVER_APPLY_STAKE = ethers.parseEther("0.01");

  const companyDid = "did:mesh:company:acme";
  const companyName = "ACME Corp";
  const talentDid = "did:mesh:talent:alice";
  const jobId = ethers.encodeBytes32String("job-001");
  const jobTitle = "Solidity Developer";
  const jobDescription = "Build smart contracts";
  const requirementsRadar = [8000, 7500, 9000, 6500, 7000, 8500];
  const minMatchScore = 7000;

  const ResourceType = {
    GPU_HOUR: 0,
    API_CREDIT: 1,
    TOOL_SUBSCRIPTION: 2,
    GPU_STORAGE: 3,
  };

  beforeEach(async function () {
    [owner, companyOwner, talent, matcher, unauthorized, other] = await ethers.getSigners();

    const JobMarket = await ethers.getContractFactory("JobMarket");
    jobMarket = await JobMarket.deploy(MINIMUM_JOB_STAKE, MINIMUM_APPLY_STAKE);
    await jobMarket.waitForDeployment();

    // Authorize matcher
    await jobMarket.setAuthorizedMatcher(matcher.address, true);
  });

  /*//////////////////////////////////////////////////////////////
                        1. Company Registration
  //////////////////////////////////////////////////////////////*/

  describe("Company Registration", function () {
    it("should allow a user to register a company", async function () {
      const tx = await jobMarket.connect(companyOwner).registerCompany(companyDid, companyName);

      await expect(tx)
        .to.emit(jobMarket, "CompanyRegistered")
        .withArgs(companyDid, companyOwner.address, companyName);

      const company = await jobMarket.getCompany(companyDid);
      expect(company.name).to.equal(companyName);
      expect(company.companyOwner).to.equal(companyOwner.address);
      expect(company.active).to.equal(true);

      expect(await jobMarket.companyRegistered(companyDid)).to.equal(true);
      expect(await jobMarket.getCompanyDidByAddress(companyOwner.address)).to.equal(companyDid);
      expect(await jobMarket.companyCount()).to.equal(1);
    });

    it("should reject empty DID", async function () {
      await expect(
        jobMarket.connect(companyOwner).registerCompany("", companyName)
      ).to.be.revertedWithCustomError(jobMarket, "EmptyDID");
    });

    it("should reject empty company name", async function () {
      await expect(
        jobMarket.connect(companyOwner).registerCompany(companyDid, "")
      ).to.be.revertedWithCustomError(jobMarket, "EmptyInput");
    });

    it("should reject duplicate DID registration", async function () {
      await jobMarket.connect(companyOwner).registerCompany(companyDid, companyName);
      await expect(
        jobMarket.connect(other).registerCompany(companyDid, "Other Corp")
      ).to.be.revertedWithCustomError(jobMarket, "CompanyAlreadyRegistered");
    });

    it("should reject duplicate address registration", async function () {
      await jobMarket.connect(companyOwner).registerCompany(companyDid, companyName);
      await expect(
        jobMarket.connect(companyOwner).registerCompany("did:mesh:company:other", "Other Corp")
      ).to.be.revertedWithCustomError(jobMarket, "CompanyAlreadyRegistered");
    });
  });

  /*//////////////////////////////////////////////////////////////
                        2. Job Posting with Stake
  //////////////////////////////////////////////////////////////*/

  describe("Job Posting", function () {
    beforeEach(async function () {
      await jobMarket.connect(companyOwner).registerCompany(companyDid, companyName);
    });

    it("should allow company owner to post a job with ETH stake", async function () {
      const tx = await jobMarket
        .connect(companyOwner)
        .postJob(jobId, companyDid, jobTitle, jobDescription, requirementsRadar, minMatchScore, {
          value: OVER_JOB_STAKE,
        });

      await expect(tx)
        .to.emit(jobMarket, "JobPosted")
        .withArgs(jobId, companyDid, jobTitle, OVER_JOB_STAKE);

      const job = await jobMarket.getJob(jobId);
      expect(job.companyDid).to.equal(companyDid);
      expect(job.title).to.equal(jobTitle);
      expect(job.description).to.equal(jobDescription);
      expect(job.minMatchScore).to.equal(minMatchScore);
      expect(job.stakeAmount).to.equal(OVER_JOB_STAKE);
      expect(job.status).to.equal(0); // JobStatus.Active
      expect(job.createdAt).to.be.gt(0);

      for (let i = 0; i < 6; i++) {
        expect(job.requirementsRadar[i]).to.equal(requirementsRadar[i]);
      }

      expect(await jobMarket.jobCount()).to.equal(1);
    });

    it("should reject job posting with insufficient stake", async function () {
      await expect(
        jobMarket
          .connect(companyOwner)
          .postJob(jobId, companyDid, jobTitle, jobDescription, requirementsRadar, minMatchScore, {
            value: ethers.parseEther("0.005"),
          })
      ).to.be.revertedWithCustomError(jobMarket, "InsufficientStake");
    });

    it("should reject job posting with empty jobId", async function () {
      await expect(
        jobMarket
          .connect(companyOwner)
          .postJob(ethers.ZeroHash, companyDid, jobTitle, jobDescription, requirementsRadar, minMatchScore, {
            value: OVER_JOB_STAKE,
          })
      ).to.be.revertedWithCustomError(jobMarket, "EmptyInput");
    });

    it("should reject job posting with empty title", async function () {
      await expect(
        jobMarket
          .connect(companyOwner)
          .postJob(jobId, companyDid, "", jobDescription, requirementsRadar, minMatchScore, {
            value: OVER_JOB_STAKE,
          })
      ).to.be.revertedWithCustomError(jobMarket, "EmptyInput");
    });

    it("should reject duplicate jobId", async function () {
      await jobMarket
        .connect(companyOwner)
        .postJob(jobId, companyDid, jobTitle, jobDescription, requirementsRadar, minMatchScore, {
          value: OVER_JOB_STAKE,
        });

      await expect(
        jobMarket
          .connect(companyOwner)
          .postJob(jobId, companyDid, "Other Title", jobDescription, requirementsRadar, minMatchScore, {
            value: OVER_JOB_STAKE,
          })
      ).to.be.revertedWithCustomError(jobMarket, "JobAlreadyExists");
    });

    it("should reject job posting for unregistered company", async function () {
      await expect(
        jobMarket
          .connect(other)
          .postJob(jobId, "did:mesh:company:unknown", jobTitle, jobDescription, requirementsRadar, minMatchScore, {
            value: OVER_JOB_STAKE,
          })
      ).to.be.revertedWithCustomError(jobMarket, "CompanyNotFound");
    });

    it("should reject job posting by non-company-owner", async function () {
      await expect(
        jobMarket
          .connect(other)
          .postJob(jobId, companyDid, jobTitle, jobDescription, requirementsRadar, minMatchScore, {
            value: OVER_JOB_STAKE,
          })
      ).to.be.revertedWithCustomError(jobMarket, "NotCompanyOwner");
    });

    it("should reject job posting with invalid minMatchScore", async function () {
      await expect(
        jobMarket
          .connect(companyOwner)
          .postJob(jobId, companyDid, jobTitle, jobDescription, requirementsRadar, 10001, {
            value: OVER_JOB_STAKE,
          })
      ).to.be.revertedWithCustomError(jobMarket, "InvalidMatchScore");
    });

    it("should reject job posting with radar value exceeding max", async function () {
      const badRadar = [...requirementsRadar];
      badRadar[3] = 10001;
      await expect(
        jobMarket
          .connect(companyOwner)
          .postJob(jobId, companyDid, jobTitle, jobDescription, badRadar, minMatchScore, {
            value: OVER_JOB_STAKE,
          })
      ).to.be.revertedWithCustomError(jobMarket, "InvalidMatchScore");
    });
  });

  /*//////////////////////////////////////////////////////////////
                        3. Job Application
  //////////////////////////////////////////////////////////////*/

  describe("Job Application", function () {
    beforeEach(async function () {
      await jobMarket.connect(companyOwner).registerCompany(companyDid, companyName);
      await jobMarket
        .connect(companyOwner)
        .postJob(jobId, companyDid, jobTitle, jobDescription, requirementsRadar, minMatchScore, {
          value: OVER_JOB_STAKE,
        });
    });

    it("should allow talent to apply with ETH stake", async function () {
      const tx = await jobMarket.connect(talent).applyJob(jobId, talentDid, {
        value: OVER_APPLY_STAKE,
      });

      await expect(tx)
        .to.emit(jobMarket, "JobApplied")
        .withArgs(jobId, talentDid, OVER_APPLY_STAKE);

      const app = await jobMarket.getApplication(jobId, talentDid);
      expect(app.stakeAmount).to.equal(OVER_APPLY_STAKE);
      expect(app.status).to.equal(0); // ApplicationStatus.Pending
      expect(app.appliedAt).to.be.gt(0);

      const applicants = await jobMarket.getJobApplicants(jobId);
      expect(applicants).to.deep.equal([talentDid]);
    });

    it("should reject application to non-existent job", async function () {
      await expect(
        jobMarket.connect(talent).applyJob(ethers.encodeBytes32String("no-job"), talentDid, {
          value: OVER_APPLY_STAKE,
        })
      ).to.be.revertedWithCustomError(jobMarket, "JobNotFound");
    });

    it("should reject application with empty DID", async function () {
      await expect(
        jobMarket.connect(talent).applyJob(jobId, "", {
          value: OVER_APPLY_STAKE,
        })
      ).to.be.revertedWithCustomError(jobMarket, "EmptyDID");
    });

    it("should reject application with insufficient stake", async function () {
      await expect(
        jobMarket.connect(talent).applyJob(jobId, talentDid, {
          value: ethers.parseEther("0.001"),
        })
      ).to.be.revertedWithCustomError(jobMarket, "InsufficientStake");
    });

    it("should reject duplicate application", async function () {
      await jobMarket.connect(talent).applyJob(jobId, talentDid, {
        value: OVER_APPLY_STAKE,
      });

      await expect(
        jobMarket.connect(talent).applyJob(jobId, talentDid, {
          value: OVER_APPLY_STAKE,
        })
      ).to.be.revertedWithCustomError(jobMarket, "AlreadyApplied");
    });

    it("should reject application to non-active job", async function () {
      await jobMarket.connect(companyOwner).closeJob(jobId);

      await expect(
        jobMarket.connect(talent).applyJob(jobId, talentDid, {
          value: OVER_APPLY_STAKE,
        })
      ).to.be.revertedWithCustomError(jobMarket, "InvalidJobStatus");
    });
  });

  /*//////////////////////////////////////////////////////////////
                        4. Job Matching
  //////////////////////////////////////////////////////////////*/

  describe("Job Matching", function () {
    beforeEach(async function () {
      await jobMarket.connect(companyOwner).registerCompany(companyDid, companyName);
      await jobMarket
        .connect(companyOwner)
        .postJob(jobId, companyDid, jobTitle, jobDescription, requirementsRadar, minMatchScore, {
          value: OVER_JOB_STAKE,
        });
      await jobMarket.connect(talent).applyJob(jobId, talentDid, {
        value: OVER_APPLY_STAKE,
      });
    });

    it("should allow authorized matcher to record a match", async function () {
      const matchScore = 8500;
      const tx = await jobMarket.connect(matcher).recordMatch(jobId, talentDid, matchScore);

      await expect(tx)
        .to.emit(jobMarket, "MatchCompleted")
        .withArgs(jobId, talentDid, matchScore);

      const matchResult = await jobMarket.getMatch(jobId, talentDid);
      expect(matchResult.matchScore).to.equal(matchScore);
      expect(matchResult.settled).to.equal(false);
      expect(matchResult.matchedAt).to.be.gt(0);
    });

    it("should allow owner to record a match", async function () {
      const matchScore = 7500;
      await expect(jobMarket.connect(owner).recordMatch(jobId, talentDid, matchScore))
        .to.emit(jobMarket, "MatchCompleted")
        .withArgs(jobId, talentDid, matchScore);
    });

    it("should reject match by unauthorized caller", async function () {
      await expect(
        jobMarket.connect(unauthorized).recordMatch(jobId, talentDid, 8000)
      ).to.be.revertedWithCustomError(jobMarket, "NotAuthorizedMatcher");
    });

    it("should reject match for non-existent job", async function () {
      await expect(
        jobMarket.connect(matcher).recordMatch(ethers.encodeBytes32String("no-job"), talentDid, 8000)
      ).to.be.revertedWithCustomError(jobMarket, "JobNotFound");
    });

    it("should reject match for talent who did not apply", async function () {
      await expect(
        jobMarket.connect(matcher).recordMatch(jobId, "did:mesh:talent:bob", 8000)
      ).to.be.revertedWithCustomError(jobMarket, "AlreadyApplied");
    });

    it("should reject match with score exceeding max", async function () {
      await expect(
        jobMarket.connect(matcher).recordMatch(jobId, talentDid, 10001)
      ).to.be.revertedWithCustomError(jobMarket, "InvalidMatchScore");
    });

    it("should update application status to Shortlisted when score meets threshold", async function () {
      await jobMarket.connect(matcher).recordMatch(jobId, talentDid, minMatchScore);
      const app = await jobMarket.getApplication(jobId, talentDid);
      expect(app.status).to.equal(1); // ApplicationStatus.Shortlisted
    });

    it("should keep application status Pending when score below threshold", async function () {
      await jobMarket.connect(matcher).recordMatch(jobId, talentDid, minMatchScore - 1);
      const app = await jobMarket.getApplication(jobId, talentDid);
      expect(app.status).to.equal(0); // ApplicationStatus.Pending
    });
  });

  /*//////////////////////////////////////////////////////////////
                        5. Match Settlement
  //////////////////////////////////////////////////////////////*/

  describe("Match Settlement", function () {
    beforeEach(async function () {
      await jobMarket.connect(companyOwner).registerCompany(companyDid, companyName);
      await jobMarket
        .connect(companyOwner)
        .postJob(jobId, companyDid, jobTitle, jobDescription, requirementsRadar, minMatchScore, {
          value: OVER_JOB_STAKE,
        });
      await jobMarket.connect(talent).applyJob(jobId, talentDid, {
        value: OVER_APPLY_STAKE,
      });
      await jobMarket.connect(matcher).recordMatch(jobId, talentDid, 8500);
    });

    it("should allow company owner to settle a match", async function () {
      const companyBalanceBefore = await ethers.provider.getBalance(companyOwner.address);

      const tx = await jobMarket.connect(companyOwner).settleJob(jobId, talentDid);

      await expect(tx)
        .to.emit(jobMarket, "JobSettled")
        .withArgs(jobId, talentDid, OVER_JOB_STAKE, OVER_APPLY_STAKE);

      const job = await jobMarket.getJob(jobId);
      expect(job.status).to.equal(4); // JobStatus.Settled
      expect(job.stakeAmount).to.equal(0);

      const app = await jobMarket.getApplication(jobId, talentDid);
      expect(app.status).to.equal(3); // ApplicationStatus.Hired
      expect(app.stakeAmount).to.equal(0);

      const matchResult = await jobMarket.getMatch(jobId, talentDid);
      expect(matchResult.settled).to.equal(true);

      // Company stake refunded
      const companyBalanceAfter = await ethers.provider.getBalance(companyOwner.address);
      expect(companyBalanceAfter).to.be.gt(companyBalanceBefore);
    });

    it("should allow contract owner to settle a match", async function () {
      await expect(jobMarket.connect(owner).settleJob(jobId, talentDid))
        .to.emit(jobMarket, "JobSettled")
        .withArgs(jobId, talentDid, OVER_JOB_STAKE, OVER_APPLY_STAKE);
    });

    it("should reject settlement by unauthorized caller", async function () {
      await expect(
        jobMarket.connect(unauthorized).settleJob(jobId, talentDid)
      ).to.be.revertedWithCustomError(jobMarket, "NotCompanyOwner");
    });

    it("should reject settlement for non-existent job", async function () {
      await expect(
        jobMarket.connect(companyOwner).settleJob(ethers.encodeBytes32String("no-job"), talentDid)
      ).to.be.revertedWithCustomError(jobMarket, "JobNotFound");
    });

    it("should reject settlement for already settled job", async function () {
      await jobMarket.connect(companyOwner).settleJob(jobId, talentDid);
      await expect(
        jobMarket.connect(companyOwner).settleJob(jobId, talentDid)
      ).to.be.revertedWithCustomError(jobMarket, "InvalidJobStatus");
    });

    it("should reject settlement for talent who did not apply", async function () {
      await expect(
        jobMarket.connect(companyOwner).settleJob(jobId, "did:mesh:talent:bob")
      ).to.be.revertedWithCustomError(jobMarket, "AlreadyApplied");
    });

    it("should reject settlement when match does not exist", async function () {
      const otherTalentDid = "did:mesh:talent:bob";
      await jobMarket.connect(talent).applyJob(jobId, otherTalentDid, {
        value: OVER_APPLY_STAKE,
      });
      // No recordMatch for otherTalentDid
      await expect(
        jobMarket.connect(companyOwner).settleJob(jobId, otherTalentDid)
      ).to.be.revertedWithCustomError(jobMarket, "MatchNotFound");
    });

    it("should reject settlement when match already settled", async function () {
      await jobMarket.connect(companyOwner).settleJob(jobId, talentDid);
      await expect(
        jobMarket.connect(companyOwner).settleJob(jobId, talentDid)
      ).to.be.revertedWithCustomError(jobMarket, "InvalidJobStatus");
    });
  });

  /*//////////////////////////////////////////////////////////////
                        6. Match Verification
  //////////////////////////////////////////////////////////////*/

  describe("Match Verification", function () {
    beforeEach(async function () {
      await jobMarket.connect(companyOwner).registerCompany(companyDid, companyName);
      await jobMarket
        .connect(companyOwner)
        .postJob(jobId, companyDid, jobTitle, jobDescription, requirementsRadar, minMatchScore, {
          value: OVER_JOB_STAKE,
        });
      await jobMarket.connect(talent).applyJob(jobId, talentDid, {
        value: OVER_APPLY_STAKE,
      });
    });

    it("should return match details via getMatch after recordMatch", async function () {
      await jobMarket.connect(matcher).recordMatch(jobId, talentDid, 8800);

      const matchResult = await jobMarket.getMatch(jobId, talentDid);
      expect(matchResult.matchScore).to.equal(8800);
      expect(matchResult.settled).to.equal(false);
      expect(matchResult.matchedAt).to.be.gt(0);
    });

    it("should revert getMatch when match does not exist", async function () {
      await expect(jobMarket.getMatch(jobId, talentDid)).to.be.revertedWithCustomError(
        jobMarket,
        "MatchNotFound"
      );
    });

    it("should reflect settled status after settlement", async function () {
      await jobMarket.connect(matcher).recordMatch(jobId, talentDid, 8800);
      await jobMarket.connect(companyOwner).settleJob(jobId, talentDid);

      const matchResult = await jobMarket.getMatch(jobId, talentDid);
      expect(matchResult.settled).to.equal(true);
      expect(matchResult.matchScore).to.equal(8800);
    });
  });

  /*//////////////////////////////////////////////////////////////
                        7. Query Functions
  //////////////////////////////////////////////////////////////*/

  describe("Query Functions", function () {
    beforeEach(async function () {
      await jobMarket.connect(companyOwner).registerCompany(companyDid, companyName);
      await jobMarket
        .connect(companyOwner)
        .postJob(jobId, companyDid, jobTitle, jobDescription, requirementsRadar, minMatchScore, {
          value: OVER_JOB_STAKE,
        });
      await jobMarket.connect(talent).applyJob(jobId, talentDid, {
        value: OVER_APPLY_STAKE,
      });
    });

    it("getJob should return correct job details", async function () {
      const job = await jobMarket.getJob(jobId);
      expect(job.companyDid).to.equal(companyDid);
      expect(job.title).to.equal(jobTitle);
      expect(job.description).to.equal(jobDescription);
      expect(job.minMatchScore).to.equal(minMatchScore);
      expect(job.stakeAmount).to.equal(OVER_JOB_STAKE);
      expect(job.status).to.equal(0); // Active
    });

    it("getJob should revert for non-existent job", async function () {
      await expect(jobMarket.getJob(ethers.encodeBytes32String("no-job"))).to.be.revertedWithCustomError(
        jobMarket,
        "JobNotFound"
      );
    });

    it("getApplication should return correct application details", async function () {
      const app = await jobMarket.getApplication(jobId, talentDid);
      expect(app.stakeAmount).to.equal(OVER_APPLY_STAKE);
      expect(app.status).to.equal(0); // Pending
      expect(app.appliedAt).to.be.gt(0);
    });

    it("getApplication should revert for non-existent application", async function () {
      await expect(jobMarket.getApplication(jobId, "did:mesh:talent:bob")).to.be.revertedWithCustomError(
        jobMarket,
        "AlreadyApplied"
      );
    });

    it("getCompanyJobs should return list of job IDs", async function () {
      const jobs = await jobMarket.getCompanyJobs(companyDid);
      expect(jobs.length).to.equal(1);
      expect(jobs[0]).to.equal(jobId);
    });

    it("getCompanyJobs should revert for unregistered company", async function () {
      await expect(jobMarket.getCompanyJobs("did:mesh:company:unknown")).to.be.revertedWithCustomError(
        jobMarket,
        "CompanyNotFound"
      );
    });

    it("getJobApplicants should return list of applicant DIDs", async function () {
      const applicants = await jobMarket.getJobApplicants(jobId);
      expect(applicants.length).to.equal(1);
      expect(applicants[0]).to.equal(talentDid);
    });

    it("getJobApplicants should revert for non-existent job", async function () {
      await expect(jobMarket.getJobApplicants(ethers.encodeBytes32String("no-job"))).to.be.revertedWithCustomError(
        jobMarket,
        "JobNotFound"
      );
    });

    it("getCompany should return correct company details", async function () {
      const company = await jobMarket.getCompany(companyDid);
      expect(company.name).to.equal(companyName);
      expect(company.companyOwner).to.equal(companyOwner.address);
      expect(company.active).to.equal(true);
      expect(company.registeredAt).to.be.gt(0);
    });

    it("companyRegistered should return correct boolean", async function () {
      expect(await jobMarket.companyRegistered(companyDid)).to.equal(true);
      expect(await jobMarket.companyRegistered("did:mesh:company:unknown")).to.equal(false);
    });

    it("getCompanyDidByAddress should return correct DID", async function () {
      expect(await jobMarket.getCompanyDidByAddress(companyOwner.address)).to.equal(companyDid);
      expect(await jobMarket.getCompanyDidByAddress(other.address)).to.equal("");
    });
  });

  /*//////////////////////////////////////////////////////////////
                        8. Authorization Checks
  //////////////////////////////////////////////////////////////*/

  describe("Authorization Checks", function () {
    beforeEach(async function () {
      await jobMarket.connect(companyOwner).registerCompany(companyDid, companyName);
      await jobMarket
        .connect(companyOwner)
        .postJob(jobId, companyDid, jobTitle, jobDescription, requirementsRadar, minMatchScore, {
          value: OVER_JOB_STAKE,
        });
      await jobMarket.connect(talent).applyJob(jobId, talentDid, {
        value: OVER_APPLY_STAKE,
      });
    });

    it("should allow only owner to set authorized matcher", async function () {
      await expect(jobMarket.connect(owner).setAuthorizedMatcher(other.address, true)).to.not.be.reverted;
      expect(await jobMarket.authorizedMatchers(other.address)).to.equal(true);
    });

    it("should reject unauthorized caller setting matcher", async function () {
      await expect(
        jobMarket.connect(unauthorized).setAuthorizedMatcher(other.address, true)
      ).to.be.revertedWithCustomError(jobMarket, "NotCompanyOwner");
    });

    it("should allow only owner to set minimum job stake", async function () {
      const newStake = ethers.parseEther("0.05");
      await jobMarket.connect(owner).setMinimumJobStake(newStake);
      expect(await jobMarket.minimumJobStake()).to.equal(newStake);
    });

    it("should reject unauthorized caller setting minimum job stake", async function () {
      await expect(
        jobMarket.connect(unauthorized).setMinimumJobStake(ethers.parseEther("0.05"))
      ).to.be.revertedWithCustomError(jobMarket, "NotCompanyOwner");
    });

    it("should allow only owner to set minimum apply stake", async function () {
      const newStake = ethers.parseEther("0.01");
      await jobMarket.connect(owner).setMinimumApplyStake(newStake);
      expect(await jobMarket.minimumApplyStake()).to.equal(newStake);
    });

    it("should reject unauthorized caller setting minimum apply stake", async function () {
      await expect(
        jobMarket.connect(unauthorized).setMinimumApplyStake(ethers.parseEther("0.01"))
      ).to.be.revertedWithCustomError(jobMarket, "NotCompanyOwner");
    });

    it("should enforce onlyMatcher on recordMatch", async function () {
      await expect(
        jobMarket.connect(unauthorized).recordMatch(jobId, talentDid, 8000)
      ).to.be.revertedWithCustomError(jobMarket, "NotAuthorizedMatcher");

      // matcher is authorized
      await expect(jobMarket.connect(matcher).recordMatch(jobId, talentDid, 8000)).to.not.be.reverted;
    });

    it("should enforce owner-or-company-owner on settleJob", async function () {
      await jobMarket.connect(matcher).recordMatch(jobId, talentDid, 8000);

      await expect(jobMarket.connect(unauthorized).settleJob(jobId, talentDid)).to.be.reverted;
      await expect(jobMarket.connect(companyOwner).settleJob(jobId, talentDid)).to.not.be.reverted;
    });

    it("should enforce owner-or-company-owner on closeJob", async function () {
      await expect(jobMarket.connect(unauthorized).closeJob(jobId)).to.be.reverted;
      await expect(jobMarket.connect(companyOwner).closeJob(jobId)).to.not.be.reverted;
    });
  });

  /*//////////////////////////////////////////////////////////////
                        9. Close Job
  //////////////////////////////////////////////////////////////*/

  describe("Close Job", function () {
    beforeEach(async function () {
      await jobMarket.connect(companyOwner).registerCompany(companyDid, companyName);
      await jobMarket
        .connect(companyOwner)
        .postJob(jobId, companyDid, jobTitle, jobDescription, requirementsRadar, minMatchScore, {
          value: OVER_JOB_STAKE,
        });
    });

    it("should allow company owner to close job and refund stake", async function () {
      const balanceBefore = await ethers.provider.getBalance(companyOwner.address);

      const tx = await jobMarket.connect(companyOwner).closeJob(jobId);
      await expect(tx).to.not.be.reverted;

      const job = await jobMarket.getJob(jobId);
      expect(job.status).to.equal(3); // JobStatus.Closed
      expect(job.stakeAmount).to.equal(0);

      const balanceAfter = await ethers.provider.getBalance(companyOwner.address);
      expect(balanceAfter).to.be.gt(balanceBefore);
    });

    it("should allow contract owner to close job", async function () {
      await expect(jobMarket.connect(owner).closeJob(jobId)).to.not.be.reverted;
    });

    it("should reject closing already closed job", async function () {
      await jobMarket.connect(companyOwner).closeJob(jobId);
      await expect(jobMarket.connect(companyOwner).closeJob(jobId)).to.be.revertedWithCustomError(
        jobMarket,
        "InvalidJobStatus"
      );
    });

    it("should reject closing already settled job", async function () {
      await jobMarket.connect(talent).applyJob(jobId, talentDid, {
        value: OVER_APPLY_STAKE,
      });
      await jobMarket.connect(matcher).recordMatch(jobId, talentDid, 8000);
      await jobMarket.connect(companyOwner).settleJob(jobId, talentDid);

      await expect(jobMarket.connect(companyOwner).closeJob(jobId)).to.be.revertedWithCustomError(
        jobMarket,
        "InvalidJobStatus"
      );
    });
  });
});
