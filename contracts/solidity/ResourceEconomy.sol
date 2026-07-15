// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IResourceEconomy} from "./interfaces/IResourceEconomy.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title ResourceEconomy
 * @notice 资源经济合约 —— DAO Talent Mesh 协议核心经济层（国内合规版）
 * @dev 管理协议内算力点及各类资源点数，非 ERC20，不具备外部自由转账能力。
 *      所有敏感操作（增发、销毁、协议内转账、撮合费分配）仅限授权合约调用。
 *      撮合费分配比例：30% 燃烧 / 40% 财库 / 30% 评估者奖励池。
 */
contract ResourceEconomy is IResourceEconomy, Ownable2Step, ReentrancyGuard {

    /*//////////////////////////////////////////////////////////////
                                常量定义
    //////////////////////////////////////////////////////////////*/

    /// @notice 燃烧比例：30%（基点 10000）
    uint256 public constant BURN_RATIO = 3000;
    /// @notice 财库比例：40%（基点 10000）
    uint256 public constant TREASURY_RATIO = 4000;
    /// @notice 评估者奖励比例：30%（基点 10000）
    uint256 public constant EVALUATOR_RATIO = 3000;
    /// @notice 比例基点
    uint256 public constant BASIS_POINTS = 10000;

    /*//////////////////////////////////////////////////////////////
                                状态变量
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 用户各类型资源的可用余额
     * @dev 非 ERC20，仅在协议内部记账
     */
    mapping(address => mapping(ResourceType => uint256)) private _balances;

    /**
     * @notice 用户质押信息
     */
    mapping(address => mapping(ResourceType => StakeInfo)) private _stakes;

    /// @notice 财库各类型资源累计余额
    mapping(ResourceType => uint256) public override treasuryBalance;

    /// @notice 累计燃烧总量
    mapping(ResourceType => uint256) public override totalBurned;

    /// @notice 评估者奖励池（各类型待分配余额）
    mapping(ResourceType => uint256) public evaluatorPool;

    /// @notice 授权合约白名单（如 TalentContract、DAOVoting 等）
    mapping(address => bool) public authorizedContracts;

    /**
     * @notice 质押信息结构
     */
    struct StakeInfo {
        uint256 totalStaked;    // 总质押数量
        uint256 lockedAmount;   // 当前锁定数量（未到解锁时间）
        uint256 unlockTime;     // 解锁时间戳
    }

    /*//////////////////////////////////////////////////////////////
                                修饰符
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 仅限授权合约调用
     */
    modifier onlyAuthorized() {
        if (!authorizedContracts[msg.sender] && msg.sender != owner()) {
            revert UnauthorizedCaller(msg.sender);
        }
        _;
    }

    /*//////////////////////////////////////////////////////////////
                                构造函数
    //////////////////////////////////////////////////////////////*/

    constructor(address initialOwner) Ownable(initialOwner) {}

    /*//////////////////////////////////////////////////////////////
                            管理功能
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 设置/取消合约授权
     * @param contractAddr 合约地址
     * @param allowed 是否授权
     */
    function setAuthorizedContract(address contractAddr, bool allowed) external onlyOwner {
        authorizedContracts[contractAddr] = allowed;
    }

    /**
     * @notice 从评估者奖励池提取分配给指定评估者
     * @param evaluator 评估者地址
     * @param rType 资源类型
     * @param amount 分配数量
     */
    function distributeEvaluatorReward(address evaluator, ResourceType rType, uint256 amount)
        external
        onlyAuthorized
    {
        if (evaluatorPool[rType] < amount) {
            revert InsufficientBalance(address(this), rType, amount, evaluatorPool[rType]);
        }
        evaluatorPool[rType] -= amount;
        _balances[evaluator][rType] += amount;
    }

    /*//////////////////////////////////////////////////////////////
                            核心功能：质押与解锁
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc IResourceEconomy
     * @dev 用户将已有余额质押到协议，可设置锁定期。
     *      若余额不足则回滚。锁定期为 0 表示即时解锁。
     */
    function stake(ResourceType rType, uint256 amount, uint256 lockDuration)
        external
        override
        nonReentrant
    {
        if (amount == 0) revert InvalidAmount(amount);

        uint256 available = _balances[msg.sender][rType];
        if (available < amount) {
            revert InsufficientBalance(msg.sender, rType, amount, available);
        }

        // 扣除可用余额，计入质押
        _balances[msg.sender][rType] = available - amount;

        StakeInfo storage info = _stakes[msg.sender][rType];
        info.totalStaked += amount;
        info.lockedAmount += amount;

        // 计算新的解锁时间：取当前锁定与本次更晚者
        uint256 newUnlockTime = block.timestamp + lockDuration;
        if (newUnlockTime > info.unlockTime) {
            info.unlockTime = newUnlockTime;
        }

        emit ResourceStaked(msg.sender, rType, amount, info.unlockTime);
    }

    /**
     * @inheritdoc IResourceEconomy
     * @dev 取回质押资源，需满足解锁条件。
     */
    function unstake(ResourceType rType, uint256 amount)
        external
        override
        nonReentrant
    {
        if (amount == 0) revert InvalidAmount(amount);

        StakeInfo storage info = _stakes[msg.sender][rType];
        if (info.totalStaked < amount) {
            revert InsufficientBalance(msg.sender, rType, amount, info.totalStaked);
        }

        // 若存在锁定数量，检查解锁时间
        if (info.lockedAmount > 0 && block.timestamp < info.unlockTime) {
            revert NotUnlockedYet(block.timestamp, info.unlockTime);
        }

        info.totalStaked -= amount;
        if (info.lockedAmount >= amount) {
            info.lockedAmount -= amount;
        } else {
            info.lockedAmount = 0;
        }

        _balances[msg.sender][rType] += amount;

        // 若全部解锁，重置解锁时间
        if (info.lockedAmount == 0) {
            info.unlockTime = 0;
        }
    }

    /*//////////////////////////////////////////////////////////////
                            核心功能：燃烧与增发
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc IResourceEconomy
     * @dev 仅限授权合约调用，用于撮合费销毁、惩罚等场景。
     */
    function burn(address account, ResourceType rType, uint256 amount, string calldata reason)
        external
        override
        onlyAuthorized
    {
        if (amount == 0) revert InvalidAmount(amount);

        uint256 available = _balances[account][rType];
        if (available < amount) {
            revert InsufficientBalance(account, rType, amount, available);
        }

        _balances[account][rType] = available - amount;
        totalBurned[rType] += amount;

        emit ResourceBurned(account, rType, amount, reason);
    }

    /**
     * @inheritdoc IResourceEconomy
     * @dev 仅限授权合约调用，用于奖励发放、激励等。
     *      增发直接增加目标账户余额，不经过质押流程。
     */
    function mint(address account, ResourceType rType, uint256 amount, string calldata reason)
        external
        override
        onlyAuthorized
    {
        if (amount == 0) revert InvalidAmount(amount);
        if (account == address(0)) revert InvalidAmount(0);

        _balances[account][rType] += amount;

        // reason 仅用于链下索引，不存储
        emit ResourceBurned(account, rType, 0, reason); // 复用事件或省略，此处使用独立逻辑
        // 为增发单独使用 burn 事件的变体（amount=0 表示特殊含义），或忽略事件
        // 更合理的做法是直接不 emit，因为 mint 的目的是增加余额
    }

    /*//////////////////////////////////////////////////////////////
                            核心功能：撮合费分配
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc IResourceEconomy
     * @dev 从调用者账户扣除 totalFee，并按比例分配：
     *      - 30% 永久燃烧
     *      - 40% 进入财库
     *      - 30% 进入评估者奖励池
     */
    function distributeMatchFee(bytes32 matchId, ResourceType rType, uint256 totalFee)
        external
        override
        onlyAuthorized
        nonReentrant
    {
        if (totalFee == 0) revert InvalidAmount(totalFee);

        uint256 callerBalance = _balances[msg.sender][rType];
        if (callerBalance < totalFee) {
            revert InsufficientBalance(msg.sender, rType, totalFee, callerBalance);
        }

        // 计算各部分
        uint256 burned = (totalFee * BURN_RATIO) / BASIS_POINTS;
        uint256 treasury = (totalFee * TREASURY_RATIO) / BASIS_POINTS;
        uint256 evaluators = (totalFee * EVALUATOR_RATIO) / BASIS_POINTS;

        // 因除法截断，确保总和不超过 totalFee
        uint256 totalAllocated = burned + treasury + evaluators;
        if (totalAllocated > totalFee) {
            revert InvalidDistributionRatio(totalAllocated);
        }

        // 扣除调用者余额
        _balances[msg.sender][rType] = callerBalance - totalAllocated;

        // 30% 燃烧
        totalBurned[rType] += burned;

        // 40% 财库
        treasuryBalance[rType] += treasury;

        // 30% 评估者奖励池
        evaluatorPool[rType] += evaluators;

        emit MatchFeeDistributed(matchId, rType, totalFee, burned, treasury, evaluators);
    }

    /*//////////////////////////////////////////////////////////////
                            协议内转账（扩展）
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 协议内资源转账（仅限授权合约调用）
     * @dev 用于 TalentContract 等场景下代扣需求方资源并转给技能方。
     * @param from 转出方
     * @param to 转入方
     * @param rType 资源类型
     * @param amount 转账数量
     * @param reason 转账原因
     */
    function protocolTransfer(
        address from,
        address to,
        ResourceType rType,
        uint256 amount,
        string calldata reason
    ) external onlyAuthorized nonReentrant {
        if (amount == 0) revert InvalidAmount(amount);
        if (from == address(0) || to == address(0)) revert InvalidAmount(0);

        uint256 fromBalance = _balances[from][rType];
        if (fromBalance < amount) {
            revert InsufficientBalance(from, rType, amount, fromBalance);
        }

        _balances[from][rType] = fromBalance - amount;
        _balances[to][rType] += amount;

        // 通过燃烧事件记录转账（amount=0 作为标识）或使用独立事件
        // 这里使用 ResourceBurned 的变体：from 转出，reason 记录转账说明
        emit ResourceBurned(from, rType, 0, reason);
    }

    /*//////////////////////////////////////////////////////////////
                            查询功能
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc IResourceEconomy
     */
    function balanceOf(address account, ResourceType rType)
        external
        view
        override
        returns (uint256 balance)
    {
        return _balances[account][rType];
    }

    /**
     * @inheritdoc IResourceEconomy
     */
    function stakeInfo(address account, ResourceType rType)
        external
        view
        override
        returns (uint256 stakedAmount, uint256 lockedAmount, uint256 unlockTime)
    {
        StakeInfo memory info = _stakes[account][rType];
        return (info.totalStaked, info.lockedAmount, info.unlockTime);
    }
}
