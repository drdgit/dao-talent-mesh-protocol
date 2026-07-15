// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title IEndorsementPool
 * @notice 社区背书池接口定义
 * @dev 定义背书提交、验证、Slash 及凭证查询的核心接口
 */
interface IEndorsementPool {
    /*//////////////////////////////////////////////////////////////
                                枚举定义
    //////////////////////////////////////////////////////////////*/

    /// @notice 背书类型枚举
    enum EndorsementType {
        COLLEAGUE,  // 同事背书
        CLIENT,     // 客户背书
        PEER,       // 同行背书
        USER        // 用户背书
    }

    /// @notice 背书状态枚举
    enum EndorsementStatus {
        PENDING,    // 待验证
        VERIFIED,   // 已验证
        REJECTED,   // 已拒绝
        SLASHED     // 已惩罚
    }

    /*//////////////////////////////////////////////////////////////
                                数据结构
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 背书记录结构体
     * @param endorser 背书人地址
     * @param target 被背书人地址
     * @param endorsementType 背书类型
     * @param stake 质押算力点
     * @param signals 六维能力信号
     * @param status 背书状态
     * @param timestamp 提交时间戳
     */
    struct Endorsement {
        address endorser;              // 背书人
        address target;                // 被背书人
        EndorsementType endorsementType; // 背书类型
        uint256 stake;                 // 质押算力点
        uint256[6] signals;            // 六维能力信号
        EndorsementStatus status;      // 背书状态
        uint256 timestamp;             // 提交时间戳
    }

    /*//////////////////////////////////////////////////////////////
                                事件定义
    //////////////////////////////////////////////////////////////*/

    /// @notice 背书已提交
    event EndorsementSubmitted(
        uint256 indexed endorsementId,
        address indexed endorser,
        address indexed target,
        EndorsementType endorsementType,
        uint256 stake
    );

    /// @notice 背书已验证
    event EndorsementVerified(
        uint256 indexed endorsementId,
        address indexed verifier,
        bool approved
    );

    /// @notice 背书已被 Slash
    event EndorsementSlashed(
        uint256 indexed endorsementId,
        address indexed endorser,
        uint256 slashAmount,
        string reason
    );

    /*//////////////////////////////////////////////////////////////
                                自定义错误
    //////////////////////////////////////////////////////////////*/

    /// @notice 无效质押金额
    error InvalidStakeAmount(uint256 provided, uint256 minimum);

    /// @notice 背书不存在
    error EndorsementNotFound(uint256 endorsementId);

    /// @notice 背书状态无效
    error InvalidEndorsementStatus(uint256 endorsementId, EndorsementStatus current);

    /// @notice 存在利益冲突
    error ConflictOfInterestDetected(address endorser, address target);

    /// @notice 无权执行操作
    error Unauthorized(address caller);

    /// @notice 不能自我背书
    error SelfEndorsementNotAllowed();

    /// @notice 信号值超出范围
    error SignalOutOfRange(uint256 index, uint256 value);

    /*//////////////////////////////////////////////////////////////
                                核心函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 提交背书
     * @param target 被背书人地址
     * @param endorsementType 背书类型
     * @param stake 质押算力点
     * @param signals 六维能力信号（0-100）
     * @return endorsementId 背书记录 ID
     */
    function submitEndorsement(
        address target,
        EndorsementType endorsementType,
        uint256 stake,
        uint256[6] calldata signals
    ) external returns (uint256 endorsementId);

    /**
     * @notice 验证背书
     * @param endorsementId 背书记录 ID
     * @param approved 是否通过验证
     */
    function verifyEndorsement(uint256 endorsementId, bool approved) external;

    /**
     * @notice 对虚假背书执行 Slash
     * @param endorsementId 背书记录 ID
     * @param reason Slash 原因
     */
    function slashEndorsement(uint256 endorsementId, string calldata reason) external;

    /**
     * @notice 获取背书详情
     * @param endorsementId 背书记录 ID
     * @return 背书记录
     */
    function getEndorsement(uint256 endorsementId) external view returns (Endorsement memory);

    /**
     * @notice 获取用户的所有背书 ID 列表
     * @param endorser 背书人地址
     * @return 背书 ID 数组
     */
    function getEndorserEndorsements(address endorser) external view returns (uint256[] memory);

    /**
     * @notice 检查是否存在利益冲突
     * @param endorser 背书人地址
     * @param target 被背书人地址
     * @return 是否存在利益冲突
     */
    function hasConflictOfInterest(address endorser, address target) external view returns (bool);

    /**
     * @notice 获取被背书人的所有背书 ID 列表
     * @param target 被背书人地址
     * @return 背书 ID 数组
     */
    function getTargetEndorsements(address target) external view returns (uint256[] memory);
}
