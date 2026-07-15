// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title IResourceEconomy
 * @notice 资源经济合约接口 —— DAO Talent Mesh 协议核心经济层
 * @dev 定义算力点及协议内资源的标准交互接口。非 ERC20，仅限协议内部流通。
 */
interface IResourceEconomy {

    /*//////////////////////////////////////////////////////////////
                                枚举定义
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 协议支持的资源类型
     * @dev 国内合规版本，所有资源均为协议内积分/点数，不具备外部转账能力
     */
    enum ResourceType {
        GPU_HOUR,           // GPU 算力小时
        API_CREDIT,         // API 调用额度
        TOOL_SUBSCRIPTION,  // 工具订阅点数
        GPU_STORAGE         // GPU 存储容量
    }

    /*//////////////////////////////////////////////////////////////
                                事件定义
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 资源质押事件
     * @param account 质押账户
     * @param rType 资源类型
     * @param amount 质押数量
     * @param unlockTime 预计解锁时间
     */
    event ResourceStaked(
        address indexed account,
        ResourceType indexed rType,
        uint256 amount,
        uint256 unlockTime
    );

    /**
     * @notice 资源燃烧事件
     * @param account 燃烧来源账户
     * @param rType 资源类型
     * @param amount 燃烧数量
     * @param reason 燃烧原因描述
     */
    event ResourceBurned(
        address indexed account,
        ResourceType indexed rType,
        uint256 amount,
        string reason
    );

    /**
     * @notice 撮合费分配事件
     * @param matchId 撮合交易标识
     * @param rType 资源类型
     * @param totalFee 总撮合费用
     * @param burned 燃烧部分 (30%)
     * @param treasury 财库部分 (40%)
     * @param evaluators 评估者奖励部分 (30%)
     */
    event MatchFeeDistributed(
        bytes32 indexed matchId,
        ResourceType indexed rType,
        uint256 totalFee,
        uint256 burned,
        uint256 treasury,
        uint256 evaluators
    );

    /*//////////////////////////////////////////////////////////////
                                错误定义
    //////////////////////////////////////////////////////////////*/

    /// @notice 余额不足
    error InsufficientBalance(address account, ResourceType rType, uint256 required, uint256 available);
    /// @notice 未达到解锁时间
    error NotUnlockedYet(uint256 currentTime, uint256 unlockTime);
    /// @notice 无效资源数量
    error InvalidAmount(uint256 amount);
    /// @notice 无权限调用
    error UnauthorizedCaller(address caller);
    /// @notice 分配比例校验失败
    error InvalidDistributionRatio(uint256 total);

    /*//////////////////////////////////////////////////////////////
                                外部函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 质押资源到协议
     * @param rType 资源类型
     * @param amount 质押数量
     * @param lockDuration 锁定时长（秒），0 表示不锁定
     */
    function stake(ResourceType rType, uint256 amount, uint256 lockDuration) external;

    /**
     * @notice 解锁并取回质押资源
     * @param rType 资源类型
     * @param amount 取回数量
     */
    function unstake(ResourceType rType, uint256 amount) external;

    /**
     * @notice 燃烧指定账户的资源（通常用于撮合费销毁）
     * @param account 目标账户
     * @param rType 资源类型
     * @param amount 燃烧数量
     * @param reason 燃烧原因
     */
    function burn(address account, ResourceType rType, uint256 amount, string calldata reason) external;

    /**
     * @notice 分配撮合费用（仅限授权合约调用）
     * @param matchId 撮合交易标识
     * @param rType 资源类型
     * @param totalFee 总费用
     */
    function distributeMatchFee(bytes32 matchId, ResourceType rType, uint256 totalFee) external;

    /**
     * @notice 向指定账户增发资源（用于评估者奖励、激励等）
     * @param account 目标账户
     * @param rType 资源类型
     * @param amount 增发数量
     * @param reason 增发原因
     */
    function mint(address account, ResourceType rType, uint256 amount, string calldata reason) external;

    /**
     * @notice 查询账户某类型资源的可用余额
     * @param account 查询账户
     * @param rType 资源类型
     * @return balance 可用余额
     */
    function balanceOf(address account, ResourceType rType) external view returns (uint256 balance);

    /**
     * @notice 查询账户某类型资源的质押详情
     * @param account 查询账户
     * @param rType 资源类型
     * @return stakedAmount 总质押数量
     * @return lockedAmount 当前锁定数量
     * @return unlockTime 解锁时间戳
     */
    function stakeInfo(address account, ResourceType rType)
        external
        view
        returns (uint256 stakedAmount, uint256 lockedAmount, uint256 unlockTime);

    /**
     * @notice 查询财库累计收入
     * @param rType 资源类型
     * @return total 财库累计数量
     */
    function treasuryBalance(ResourceType rType) external view returns (uint256 total);

    /**
     * @notice 查询累计燃烧总量
     * @param rType 资源类型
     * @return total 燃烧总量
     */
    function totalBurned(ResourceType rType) external view returns (uint256 total);
}
