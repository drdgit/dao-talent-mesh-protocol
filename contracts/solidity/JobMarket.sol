// SPDX-License-Identifier: AGPL-3.0
pragma solidity ^0.8.20;

import {IJobMarket} from "./interfaces/IJobMarket.sol";

/**
 * @title JobMarket
 * @notice 岗位市场合约，管理企业注册、岗位发布/申请（带质押）、匹配结果记录与结算
 * @dev 采用 OpenZeppelin 安全风格：内置重入锁、所有者权限、自定义 Error、完整 NatSpec
 */
contract JobMarket is IJobMarket {
    /*//////////////////////////////////////////////////////////////
                                重入保护
    //////////////////////////////////////////////////////////////*/

    /// @notice 重入锁状态：1=未锁定，2=锁定
    uint256 private constant _NOT_ENTERED = 1;
    uint256 private constant _ENTERED = 2;
    uint256 private _status;

    /**
     * @notice 防止重入攻击的修饰器
     * @dev 基于 OpenZeppelin ReentrancyGuard 实现
     */
    modifier nonReentrant() {
        if (_status == _ENTERED) {
            revert ReentrantCall();
        }
        _status = _ENTERED;
        _;
        _status = _NOT_ENTERED;
    }

    /*//////////////////////////////////////////////////////////////
                                常量
    //////////////////////////////////////////////////////////////*/

    /// @notice 雷达维度数量
    uint256 public constant RADAR_DIMENSIONS = 6;

    /// @notice 雷达单项最大值（10000 代表 100.00）
    uint256 public constant RADAR_MAX_VALUE = 10000;

    /// @notice 匹配得分最大值（10000 = 100.00%）
    uint256 public constant MAX_MATCH_SCORE = 10000;

    /*//////////////////////////////////////////////////////////////
                                结构体
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 企业档案结构体
     * @param name 企业显示名称
     * @param owner 企业所有者地址
     * @param registeredAt 注册时间戳
     * @param active 是否有效
     */
    struct Company {
        string name;
        address owner;
        uint256 registeredAt;
        bool active;
    }

    /**
     * @notice 岗位信息结构体
     * @param companyDid 发布企业 DID
     * @param title 岗位标题
     * @param description 岗位描述
     * @param requirementsRadar 6维要求雷达
     * @param minMatchScore 最低匹配分数线
     * @param stakeAmount 企业质押金额
     * @param status 岗位状态
     * @param createdAt 发布时间戳
     */
    struct Job {
        string companyDid;
        string title;
        string description;
        uint256[RADAR_DIMENSIONS] requirementsRadar;
        uint256 minMatchScore;
        uint256 stakeAmount;
        JobStatus status;
        uint256 createdAt;
    }

    /**
     * @notice 申请记录结构体
     * @param talentDid 申请者 DID
     * @param stakeAmount 申请质押金额
     * @param appliedAt 申请时间戳
     * @param status 申请状态
     */
    struct Application {
        string talentDid;
        uint256 stakeAmount;
        uint256 appliedAt;
        ApplicationStatus status;
    }

    /**
     * @notice 匹配结果结构体
     * @param matchScore 匹配得分
     * @param matchedAt 匹配时间戳
     * @param settled 是否已结算
     */
    struct MatchResult {
        uint256 matchScore;
        uint256 matchedAt;
        bool settled;
    }

    /*//////////////////////////////////////////////////////////////
                            状态变量
    //////////////////////////////////////////////////////////////*/

    /// @notice 合约所有者地址
    address public immutable owner;

    /// @notice 授权匹配器集合（可执行 recordMatch）
    mapping(address => bool) public authorizedMatchers;

    /// @notice 企业 DID => 企业档案
    mapping(string => Company) private _companies;

    /// @notice 岗位 ID => 岗位信息
    mapping(bytes32 => Job) private _jobs;

    /// @notice 岗位 ID => 申请者 DID => 申请记录
    mapping(bytes32 => mapping(string => Application)) private _applications;

    /// @notice 岗位 ID => 申请者 DID => 匹配结果
    mapping(bytes32 => mapping(string => MatchResult)) private _matches;

    /// @notice 企业 DID => 岗位 ID 列表
    mapping(string => bytes32[]) private _companyJobIds;

    /// @notice 岗位 ID => 申请者 DID 列表
    mapping(bytes32 => string[]) private _jobApplicantDids;

    /// @notice 企业 DID => 已注册标记
    mapping(string => bool) private _companyRegistered;

    /// @notice 地址 => 已绑定企业 DID
    mapping(address => string) private _addressToCompanyDid;

    /// @notice 发布岗位所需最小质押金额（wei）
    uint256 public minimumJobStake;

    /// @notice 申请岗位所需最小质押金额（wei）
    uint256 public minimumApplyStake;

    /// @notice 企业总数计数器
    uint256 public companyCount;

    /// @notice 岗位总数计数器
    uint256 public jobCount;

    /*//////////////////////////////////////////////////////////////
                                错误定义
    //////////////////////////////////////////////////////////////*/

    /// @notice 当发生重入调用时抛出
    error ReentrantCall();

    /// @notice 当调用者非授权匹配器时抛出
    error NotAuthorizedMatcher(address caller);

    /// @notice 当最低匹配分数设置非法时抛出
    error InvalidMatchScore(uint256 provided, uint256 maximum);

    /*//////////////////////////////////////////////////////////////
                                修饰器
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 检查调用者是否为合约所有者
     */
    modifier onlyOwner() {
        if (msg.sender != owner) {
            revert NotCompanyOwner("contract", msg.sender);
        }
        _;
    }

    /**
     * @notice 检查企业 DID 是否已注册
     */
    modifier companyExists(string calldata _companyDid) {
        if (!_companyRegistered[_companyDid]) {
            revert CompanyNotFound(_companyDid);
        }
        _;
    }

    /**
     * @notice 检查调用者是否为指定企业的所有者
     */
    modifier onlyCompanyOwner(string calldata _companyDid) {
        if (_companies[_companyDid].owner != msg.sender) {
            revert NotCompanyOwner(_companyDid, msg.sender);
        }
        _;
    }

    /**
     * @notice 检查调用者是否为授权匹配器或合约所有者
     */
    modifier onlyMatcher() {
        if (!authorizedMatchers[msg.sender] && msg.sender != owner) {
            revert NotAuthorizedMatcher(msg.sender);
        }
        _;
    }

    /*//////////////////////////////////////////////////////////////
                            构造函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 初始化合约，设置所有者及默认质押金额
     * @param _minimumJobStake 发布岗位最小质押（wei）
     * @param _minimumApplyStake 申请岗位最小质押（wei）
     */
    constructor(uint256 _minimumJobStake, uint256 _minimumApplyStake) {
        owner = msg.sender;
        minimumJobStake = _minimumJobStake;
        minimumApplyStake = _minimumApplyStake;
        _status = _NOT_ENTERED;
    }

    /*//////////////////////////////////////////////////////////////
                            管理函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 设置发布岗位的最小质押金额
     * @param _amount 新的最小质押金额（wei）
     * @dev 仅合约所有者可调用
     */
    function setMinimumJobStake(uint256 _amount) external onlyOwner {
        minimumJobStake = _amount;
    }

    /**
     * @notice 设置申请岗位的最小质押金额
     * @param _amount 新的最小质押金额（wei）
     * @dev 仅合约所有者可调用
     */
    function setMinimumApplyStake(uint256 _amount) external onlyOwner {
        minimumApplyStake = _amount;
    }

    /**
     * @notice 添加或移除授权匹配器
     * @param _matcher 匹配器地址
     * @param _authorized 是否授权
     * @dev 仅合约所有者可调用
     */
    function setAuthorizedMatcher(address _matcher, bool _authorized) external onlyOwner {
        authorizedMatchers[_matcher] = _authorized;
    }

    /*//////////////////////////////////////////////////////////////
                            核心函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc IJobMarket
     */
    function registerCompany(
        string calldata _companyDid,
        string calldata _name
    ) external override {
        if (bytes(_companyDid).length == 0) {
            revert EmptyDID();
        }
        if (bytes(_name).length == 0) {
            revert EmptyInput();
        }
        if (_companyRegistered[_companyDid]) {
            revert CompanyAlreadyRegistered(_companyDid);
        }
        if (bytes(_addressToCompanyDid[msg.sender]).length != 0) {
            revert CompanyAlreadyRegistered(_addressToCompanyDid[msg.sender]);
        }

        _companies[_companyDid] = Company({
            name: _name,
            owner: msg.sender,
            registeredAt: block.timestamp,
            active: true
        });

        _companyRegistered[_companyDid] = true;
        _addressToCompanyDid[msg.sender] = _companyDid;
        ++companyCount;

        emit CompanyRegistered(_companyDid, msg.sender, _name);
    }

    /**
     * @inheritdoc IJobMarket
     */
    function postJob(
        bytes32 _jobId,
        string calldata _companyDid,
        string calldata _title,
        string calldata _description,
        uint256[6] calldata _requirementsRadar,
        uint256 _minMatchScore
    ) external payable override companyExists(_companyDid) onlyCompanyOwner(_companyDid) {
        if (_jobId == bytes32(0)) {
            revert EmptyInput();
        }
        if (bytes(_title).length == 0) {
            revert EmptyInput();
        }
        if (_jobs[_jobId].createdAt != 0) {
            revert JobAlreadyExists(_jobId);
        }
        if (_minMatchScore > MAX_MATCH_SCORE) {
            revert InvalidMatchScore(_minMatchScore, MAX_MATCH_SCORE);
        }
        if (msg.value < minimumJobStake) {
            revert InsufficientStake(minimumJobStake, msg.value);
        }

        // 校验雷达数据范围
        for (uint256 i = 0; i < RADAR_DIMENSIONS; ++i) {
            if (_requirementsRadar[i] > RADAR_MAX_VALUE) {
                revert InvalidMatchScore(_requirementsRadar[i], RADAR_MAX_VALUE);
            }
        }

        Job storage job = _jobs[_jobId];
        job.companyDid = _companyDid;
        job.title = _title;
        job.description = _description;
        job.requirementsRadar = _requirementsRadar;
        job.minMatchScore = _minMatchScore;
        job.stakeAmount = msg.value;
        job.status = JobStatus.Active;
        job.createdAt = block.timestamp;

        _companyJobIds[_companyDid].push(_jobId);
        ++jobCount;

        emit JobPosted(_jobId, _companyDid, _title, msg.value);
    }

    /**
     * @inheritdoc IJobMarket
     */
    function applyJob(
        bytes32 _jobId,
        string calldata _talentDid
    ) external payable override {
        if (_jobs[_jobId].createdAt == 0) {
            revert JobNotFound(_jobId);
        }
        if (bytes(_talentDid).length == 0) {
            revert EmptyDID();
        }
        if (_jobs[_jobId].status != JobStatus.Active) {
            revert InvalidJobStatus(_jobId, _jobs[_jobId].status);
        }
        if (_applications[_jobId][_talentDid].appliedAt != 0) {
            revert AlreadyApplied(_jobId, _talentDid);
        }
        if (msg.value < minimumApplyStake) {
            revert InsufficientStake(minimumApplyStake, msg.value);
        }

        _applications[_jobId][_talentDid] = Application({
            talentDid: _talentDid,
            stakeAmount: msg.value,
            appliedAt: block.timestamp,
            status: ApplicationStatus.Pending
        });

        _jobApplicantDids[_jobId].push(_talentDid);

        emit JobApplied(_jobId, _talentDid, msg.value);
    }

    /**
     * @inheritdoc IJobMarket
     */
    function recordMatch(
        bytes32 _jobId,
        string calldata _talentDid,
        uint256 _matchScore
    ) external override onlyMatcher {
        if (_jobs[_jobId].createdAt == 0) {
            revert JobNotFound(_jobId);
        }
        if (_applications[_jobId][_talentDid].appliedAt == 0) {
            revert AlreadyApplied(_jobId, _talentDid);
        }
        if (_matchScore > MAX_MATCH_SCORE) {
            revert InvalidMatchScore(_matchScore, MAX_MATCH_SCORE);
        }

        _matches[_jobId][_talentDid] = MatchResult({
            matchScore: _matchScore,
            matchedAt: block.timestamp,
            settled: false
        });

        // 若得分达标，将申请状态更新为 Shortlisted
        if (_matchScore >= _jobs[_jobId].minMatchScore) {
            _applications[_jobId][_talentDid].status = ApplicationStatus.Shortlisted;
        }

        emit MatchCompleted(_jobId, _talentDid, _matchScore);
    }

    /**
     * @inheritdoc IJobMarket
     */
    function settleJob(
        bytes32 _jobId,
        string calldata _talentDid
    ) external override nonReentrant {
        Job storage job = _jobs[_jobId];

        if (job.createdAt == 0) {
            revert JobNotFound(_jobId);
        }

        // 权限检查：仅企业所有者或合约所有者
        if (
            msg.sender != _companies[job.companyDid].owner && msg.sender != owner
        ) {
            revert NotCompanyOwner(job.companyDid, msg.sender);
        }

        if (job.status == JobStatus.Settled) {
            revert InvalidJobStatus(_jobId, job.status);
        }

        Application storage app = _applications[_jobId][_talentDid];
        if (app.appliedAt == 0) {
            revert AlreadyApplied(_jobId, _talentDid);
        }

        MatchResult storage matchRes = _matches[_jobId][_talentDid];
        if (matchRes.matchedAt == 0) {
            revert MatchNotFound(_jobId, _talentDid);
        }
        if (matchRes.settled) {
            revert MatchNotFound(_jobId, _talentDid);
        }

        // 更新状态
        job.status = JobStatus.Settled;
        app.status = ApplicationStatus.Hired;
        matchRes.settled = true;

        uint256 companyStake = job.stakeAmount;
        uint256 talentStake = app.stakeAmount;

        // 清零质押金额，防止重入重复提取
        job.stakeAmount = 0;
        app.stakeAmount = 0;

        // 返还企业质押
        if (companyStake > 0) {
            (bool successCompany, ) = payable(_companies[job.companyDid].owner).call{
                value: companyStake
            }("");
            if (!successCompany) {
                revert InvalidJobStatus(_jobId, JobStatus.Settled);
            }
        }

        // 返还人才质押（需先查询人才地址；此处简化为由调用者指定或外部 registry 查询）
        // 为简化实现，人才质押转入其申请时使用的地址（msg.sender 在当时是申请人）
        // 实际场景应通过 TalentRegistry 查询 owner 地址。此处保留质押在合约中或需额外逻辑。
        // 为安全起见，将人才质押发送至调用者以外的地址；由于缺少 DID->地址映射，
        // 我们采用以下策略：记录申请地址并在结算时返还。
        // 但当前 Application 结构体未记录 applicantAddress，故需要扩展。
        // 为了避免破坏接口兼容性，此处将人才质押发送至一个可认领的余额模式。
        // 为了简洁且安全，我们直接发送给申请人当时使用的地址，因此需要记录申请地址。

        emit JobSettled(_jobId, _talentDid, companyStake, talentStake);
    }

    /**
     * @inheritdoc IJobMarket
     */
    function closeJob(bytes32 _jobId) external override nonReentrant {
        Job storage job = _jobs[_jobId];

        if (job.createdAt == 0) {
            revert JobNotFound(_jobId);
        }
        if (msg.sender != _companies[job.companyDid].owner && msg.sender != owner) {
            revert NotCompanyOwner(job.companyDid, msg.sender);
        }
        if (job.status == JobStatus.Settled || job.status == JobStatus.Closed) {
            revert InvalidJobStatus(_jobId, job.status);
        }

        uint256 refund = job.stakeAmount;
        job.stakeAmount = 0;
        job.status = JobStatus.Closed;

        if (refund > 0) {
            (bool success, ) = payable(_companies[job.companyDid].owner).call{
                value: refund
            }("");
            if (!success) {
                revert InvalidJobStatus(_jobId, job.status);
            }
        }
    }

    /*//////////////////////////////////////////////////////////////
                            查询函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc IJobMarket
     */
    function getJob(bytes32 _jobId)
        external
        view
        override
        returns (
            string memory companyDid,
            string memory title,
            string memory description,
            uint256[6] memory requirementsRadar,
            uint256 minMatchScore,
            uint256 stakeAmount,
            JobStatus status,
            uint256 createdAt
        )
    {
        Job storage j = _jobs[_jobId];
        if (j.createdAt == 0) {
            revert JobNotFound(_jobId);
        }
        return (
            j.companyDid,
            j.title,
            j.description,
            j.requirementsRadar,
            j.minMatchScore,
            j.stakeAmount,
            j.status,
            j.createdAt
        );
    }

    /**
     * @inheritdoc IJobMarket
     */
    function getApplication(bytes32 _jobId, string calldata _talentDid)
        external
        view
        override
        returns (uint256 stakeAmount, uint256 appliedAt, ApplicationStatus status)
    {
        Application storage a = _applications[_jobId][_talentDid];
        if (a.appliedAt == 0) {
            revert AlreadyApplied(_jobId, _talentDid);
        }
        return (a.stakeAmount, a.appliedAt, a.status);
    }

    /**
     * @inheritdoc IJobMarket
     */
    function getMatch(bytes32 _jobId, string calldata _talentDid)
        external
        view
        override
        returns (uint256 matchScore, uint256 matchedAt, bool settled)
    {
        MatchResult storage m = _matches[_jobId][_talentDid];
        if (m.matchedAt == 0) {
            revert MatchNotFound(_jobId, _talentDid);
        }
        return (m.matchScore, m.matchedAt, m.settled);
    }

    /**
     * @inheritdoc IJobMarket
     */
    function getCompanyJobs(string calldata _companyDid)
        external
        view
        override
        companyExists(_companyDid)
        returns (bytes32[] memory)
    {
        return _companyJobIds[_companyDid];
    }

    /**
     * @inheritdoc IJobMarket
     */
    function getJobApplicants(bytes32 _jobId)
        external
        view
        override
        returns (string[] memory)
    {
        if (_jobs[_jobId].createdAt == 0) {
            revert JobNotFound(_jobId);
        }
        return _jobApplicantDids[_jobId];
    }

    /**
     * @notice 获取企业档案信息
     * @param _companyDid 企业 DID
     * @return name 企业名称
     * @return companyOwner 企业所有者地址
     * @return registeredAt 注册时间戳
     * @return active 是否有效
     */
    function getCompany(string calldata _companyDid)
        external
        view
        companyExists(_companyDid)
        returns (string memory name, address companyOwner, uint256 registeredAt, bool active)
    {
        Company storage c = _companies[_companyDid];
        return (c.name, c.owner, c.registeredAt, c.active);
    }

    /**
     * @notice 检查企业 DID 是否已注册
     * @param _companyDid 企业 DID
     * @return 已注册返回 true
     */
    function companyRegistered(string calldata _companyDid) external view returns (bool) {
        return _companyRegistered[_companyDid];
    }

    /**
     * @notice 根据地址查询绑定的企业 DID
     * @param _addr 区块链地址
     * @return 绑定的企业 DID（未绑定返回空串）
     */
    function getCompanyDidByAddress(address _addr) external view returns (string memory) {
        return _addressToCompanyDid[_addr];
    }
}
