// SPDX-License-Identifier: AGPL-3.0
pragma solidity ^0.8.20;

/**
 * @title IJobMarket
 * @notice 岗位市场接口，定义企业、岗位、申请与匹配的标准交互方法
 * @dev 用于去中心化人才网络中的岗位发布、质押申请及匹配结算
 */
interface IJobMarket {
    /*//////////////////////////////////////////////////////////////
                                枚举定义
    //////////////////////////////////////////////////////////////*/

    /// @notice 岗位状态枚举
    enum JobStatus {
        Active,     // 招聘中
        Paused,     // 已暂停
        Filled,     // 已招满
        Closed,     // 已关闭
        Settled     // 已结算
    }

    /// @notice 申请状态枚举
    enum ApplicationStatus {
        Pending,    // 待处理
        Shortlisted, // 初筛通过
        Rejected,   // 已拒绝
        Hired,      // 已录用
        Refunded    // 已退款
    }

    /*//////////////////////////////////////////////////////////////
                                事件定义
    //////////////////////////////////////////////////////////////*/

    /// @notice 当新企业注册时触发
    /// @param companyDid 企业去中心化身份标识
    /// @param owner 企业所有者地址
    /// @param name 企业名称
    event CompanyRegistered(
        string indexed companyDid,
        address indexed owner,
        string name
    );

    /// @notice 当新岗位发布时触发
    /// @param jobId 岗位唯一标识
    /// @param companyDid 发布企业 DID
    /// @param title 岗位标题
    /// @param stakeAmount 企业质押金额
    event JobPosted(
        bytes32 indexed jobId,
        string indexed companyDid,
        string title,
        uint256 stakeAmount
    );

    /// @notice 当人才申请岗位时触发
    /// @param jobId 岗位唯一标识
    /// @param talentDid 申请者 DID
    /// @param stakeAmount 申请者质押金额
    event JobApplied(
        bytes32 indexed jobId,
        string indexed talentDid,
        uint256 stakeAmount
    );

    /// @notice 当匹配结果生成时触发
    /// @param jobId 岗位唯一标识
    /// @param talentDid 匹配人才 DID
    /// @param matchScore 匹配得分（0-10000）
    event MatchCompleted(
        bytes32 indexed jobId,
        string indexed talentDid,
        uint256 matchScore
    );

    /// @notice 当岗位完成结算时触发
    /// @param jobId 岗位唯一标识
    /// @param talentDid 录用人才 DID
    /// @param companyStake 企业质押返还金额
    /// @param talentStake 人才质押返还金额
    event JobSettled(
        bytes32 indexed jobId,
        string indexed talentDid,
        uint256 companyStake,
        uint256 talentStake
    );

    /*//////////////////////////////////////////////////////////////
                                错误定义
    //////////////////////////////////////////////////////////////*/

    /// @notice 当企业 DID 已存在时抛出
    error CompanyAlreadyRegistered(string companyDid);

    /// @notice 当企业 DID 不存在时抛出
    error CompanyNotFound(string companyDid);

    /// @notice 当岗位 ID 已存在时抛出
    error JobAlreadyExists(bytes32 jobId);

    /// @notice 当岗位 ID 不存在时抛出
    error JobNotFound(bytes32 jobId);

    /// @notice 当调用者非企业所有者时抛出
    error NotCompanyOwner(string companyDid, address caller);

    /// @notice 当岗位状态不允许某操作时抛出
    error InvalidJobStatus(bytes32 jobId, JobStatus current);

    /// @notice 当人才已申请过该岗位时抛出
    error AlreadyApplied(bytes32 jobId, string talentDid);

    /// @notice 当质押金额不足时抛出
    error InsufficientStake(uint256 required, uint256 provided);

    /// @notice 当匹配结果不存在时抛出
    error MatchNotFound(bytes32 jobId, string talentDid);

    /// @notice 当 DID 字符串为空时抛出
    error EmptyDID();

    /// @notice 当输入数据为空时抛出
    error EmptyInput();

    /*//////////////////////////////////////////////////////////////
                                核心函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 注册新企业
     * @param _companyDid 企业去中心化身份标识符（唯一）
     * @param _name 企业显示名称
     * @dev 每个地址只能注册一个企业 DID
     */
    function registerCompany(string calldata _companyDid, string calldata _name) external;

    /**
     * @notice 发布新岗位（需附带质押）
     * @param _jobId 岗位唯一标识符
     * @param _companyDid 发布企业的 DID
     * @param _title 岗位标题
     * @param _description 岗位描述
     * @param _requirementsRadar 岗位要求的6维雷达数据
     * @param _minMatchScore 最低匹配分数线（0-10000）
     * @dev 调用时需随交易发送不少于 minimumJobStake 的 ETH 作为质押
     */
    function postJob(
        bytes32 _jobId,
        string calldata _companyDid,
        string calldata _title,
        string calldata _description,
        uint256[6] calldata _requirementsRadar,
        uint256 _minMatchScore
    ) external payable;

    /**
     * @notice 人才申请岗位（需附带质押）
     * @param _jobId 目标岗位标识符
     * @param _talentDid 申请者 DID
     * @dev 调用时需随交易发送不少于 minimumApplyStake 的 ETH 作为质押
     */
    function applyJob(bytes32 _jobId, string calldata _talentDid) external payable;

    /**
     * @notice 记录匹配结果（通常由匹配引擎或预言机调用）
     * @param _jobId 岗位标识符
     * @param _talentDid 匹配人才 DID
     * @param _matchScore 匹配得分（0-10000）
     * @dev 仅授权匹配器或合约所有者可以调用
     */
    function recordMatch(
        bytes32 _jobId,
        string calldata _talentDid,
        uint256 _matchScore
    ) external;

    /**
     * @notice 结算岗位并返还质押
     * @param _jobId 岗位标识符
     * @param _talentDid 被录用人才 DID
     * @dev 仅企业所有者或合约所有者可以调用；录用后双方质押原路返还
     */
    function settleJob(bytes32 _jobId, string calldata _talentDid) external;

    /**
     * @notice 关闭岗位并返还企业质押
     * @param _jobId 岗位标识符
     * @dev 仅企业所有者可以调用；适用于招聘取消或自然到期
     */
    function closeJob(bytes32 _jobId) external;

    /*//////////////////////////////////////////////////////////////
                            查询函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 获取岗位详情
     * @param _jobId 岗位标识符
     * @return companyDid 发布企业 DID
     * @return title 岗位标题
     * @return description 岗位描述
     * @return requirementsRadar 6维要求雷达
     * @return minMatchScore 最低匹配分数
     * @return stakeAmount 企业质押金额
     * @return status 岗位状态
     * @return createdAt 发布时间戳
     */
    function getJob(bytes32 _jobId)
        external
        view
        returns (
            string memory companyDid,
            string memory title,
            string memory description,
            uint256[6] memory requirementsRadar,
            uint256 minMatchScore,
            uint256 stakeAmount,
            JobStatus status,
            uint256 createdAt
        );

    /**
     * @notice 获取申请详情
     * @param _jobId 岗位标识符
     * @param _talentDid 申请者 DID
     * @return stakeAmount 申请质押金额
     * @return appliedAt 申请时间戳
     * @return status 申请状态
     */
    function getApplication(bytes32 _jobId, string calldata _talentDid)
        external
        view
        returns (uint256 stakeAmount, uint256 appliedAt, ApplicationStatus status);

    /**
     * @notice 获取匹配结果
     * @param _jobId 岗位标识符
     * @param _talentDid 人才 DID
     * @return matchScore 匹配得分
     * @return matchedAt 匹配时间戳
     * @return settled 是否已结算
     */
    function getMatch(bytes32 _jobId, string calldata _talentDid)
        external
        view
        returns (uint256 matchScore, uint256 matchedAt, bool settled);

    /**
     * @notice 获取企业发布的所有岗位 ID
     * @param _companyDid 企业 DID
     * @return 岗位 ID 数组
     */
    function getCompanyJobs(string calldata _companyDid)
        external
        view
        returns (bytes32[] memory);

    /**
     * @notice 获取岗位的所有申请者 DID
     * @param _jobId 岗位标识符
     * @return 申请者 DID 数组
     */
    function getJobApplicants(bytes32 _jobId)
        external
        view
        returns (string[] memory);
}
