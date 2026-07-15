// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IEndorsementPool} from "./interfaces/IEndorsementPool.sol";

/**
 * @title EndorsementPool
 * @notice 社区背书池合约
 * @dev 实现背书提交、验证、Slash 及 SBT 风格背书凭证的不可转让记录
 */
contract EndorsementPool is IEndorsementPool {
    /*//////////////////////////////////////////////////////////////
                                常量定义
    //////////////////////////////////////////////////////////////*/

    /// @notice 最小质押金额
    uint256 public constant MINIMUM_STAKE = 1e18;

    /// @notice 信号最大值（100）
    uint256 public constant MAX_SIGNAL_VALUE = 100;

    /// @notice 验证窗口期（7 天）
    uint256 public constant VERIFICATION_WINDOW = 7 days;

    /// @notice 利益冲突锁定期（30 天）
    uint256 public constant CONFLICT_LOCK_PERIOD = 30 days;

    /*//////////////////////////////////////////////////////////////
                                状态变量
    //////////////////////////////////////////////////////////////*/

    /// @notice 合约所有者
    address public owner;

    /// @notice 背书 ID 计数器
    uint256 private _endorsementIdCounter;

    /// @notice 背书记录映射（ID => Endorsement）
    mapping(uint256 => Endorsement) private _endorsements;

    /// @notice 背书人的背书 ID 列表
    mapping(address => uint256[]) private _endorserToIds;

    /// @notice 被背书人的背书 ID 列表
    mapping(address => uint256[]) private _targetToIds;

    /// @notice 已验证背书对应的 SBT 凭证 ID（endorsementId => credentialId）
    mapping(uint256 => uint256) private _endorsementToCredential;

    /// @notice SBT 凭证计数器
    uint256 private _credentialIdCounter;

    /// @notice 凭证持有者映射（credentialId => holderAddress）
    mapping(uint256 => address) private _credentialHolder;

    /// @notice 用户持有的凭证 ID 列表
    mapping(address => uint256[]) private _holderToCredentials;

    /// @notice 凭证对应的背书 ID
    mapping(uint256 => uint256) private _credentialToEndorsement;

    /// @notice 凭证元数据 URI
    mapping(uint256 => string) private _credentialURIs;

    /// @notice 验证者集合
    mapping(address => bool) public verifiers;

    /// @notice 利益冲突关系注册（endorser => target => 过期时间）
    mapping(address => mapping(address => uint256)) public conflictExpiry;

    /// @notice 被 Slash 的背书人累计惩罚金额
    mapping(address => uint256) public totalSlashed;

    /*//////////////////////////////////////////////////////////////
                                修饰器
    //////////////////////////////////////////////////////////////*/

    /// @notice 仅所有者
    modifier onlyOwner() {
        if (msg.sender != owner) {
            revert Unauthorized(msg.sender);
        }
        _;
    }

    /// @notice 仅验证者
    modifier onlyVerifier() {
        if (!verifiers[msg.sender] && msg.sender != owner) {
            revert Unauthorized(msg.sender);
        }
        _;
    }

    /*//////////////////////////////////////////////////////////////
                                构造函数
    //////////////////////////////////////////////////////////////*/

    constructor() {
        owner = msg.sender;
        _endorsementIdCounter = 0;
        _credentialIdCounter = 0;
    }

    /*//////////////////////////////////////////////////////////////
                            管理员函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 转移合约所有权
     * @param newOwner 新所有者地址
     */
    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert Unauthorized(newOwner);
        owner = newOwner;
    }

    /**
     * @notice 添加验证者
     * @param verifier 验证者地址
     */
    function addVerifier(address verifier) external onlyOwner {
        verifiers[verifier] = true;
    }

    /**
     * @notice 移除验证者
     * @param verifier 验证者地址
     */
    function removeVerifier(address verifier) external onlyOwner {
        verifiers[verifier] = false;
    }

    /**
     * @notice 注册利益冲突关系
     * @param endorser 背书人地址
     * @param target 被背书人地址
     * @param duration 冲突持续时间（秒）
     */
    function registerConflict(
        address endorser,
        address target,
        uint256 duration
    ) external onlyOwner {
        conflictExpiry[endorser][target] = block.timestamp + duration;
        conflictExpiry[target][endorser] = block.timestamp + duration;
    }

    /**
     * @notice 清除利益冲突关系
     * @param endorser 背书人地址
     * @param target 被背书人地址
     */
    function clearConflict(address endorser, address target) external onlyOwner {
        conflictExpiry[endorser][target] = 0;
        conflictExpiry[target][endorser] = 0;
    }

    /*//////////////////////////////////////////////////////////////
                            核心功能函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc IEndorsementPool
     * @notice 提交背书，需质押算力点
     */
    function submitEndorsement(
        address target,
        EndorsementType endorsementType,
        uint256 stake,
        uint256[6] calldata signals
    ) external override returns (uint256 endorsementId) {
        // 检查自我背书
        if (msg.sender == target) {
            revert SelfEndorsementNotAllowed();
        }

        // 检查质押金额
        if (stake < MINIMUM_STAKE) {
            revert InvalidStakeAmount(stake, MINIMUM_STAKE);
        }

        // 检查信号值范围
        for (uint256 i = 0; i < 6; i++) {
            if (signals[i] > MAX_SIGNAL_VALUE) {
                revert SignalOutOfRange(i, signals[i]);
            }
        }

        // 检查利益冲突
        if (hasConflictOfInterest(msg.sender, target)) {
            revert ConflictOfInterestDetected(msg.sender, target);
        }

        // 生成背书 ID
        _endorsementIdCounter++;
        endorsementId = _endorsementIdCounter;

        // 创建背书记录
        Endorsement storage e = _endorsements[endorsementId];
        e.endorser = msg.sender;
        e.target = target;
        e.endorsementType = endorsementType;
        e.stake = stake;
        e.signals = signals;
        e.status = EndorsementStatus.PENDING;
        e.timestamp = block.timestamp;

        // 维护索引
        _endorserToIds[msg.sender].push(endorsementId);
        _targetToIds[target].push(endorsementId);

        // 触发事件
        emit EndorsementSubmitted(
            endorsementId,
            msg.sender,
            target,
            endorsementType,
            stake
        );

        return endorsementId;
    }

    /**
     * @inheritdoc IEndorsementPool
     * @notice 验证背书（仅验证者可调用）
     */
    function verifyEndorsement(uint256 endorsementId, bool approved) external override onlyVerifier {
        Endorsement storage e = _endorsements[endorsementId];

        // 检查背书存在性
        if (e.timestamp == 0) {
            revert EndorsementNotFound(endorsementId);
        }

        // 检查状态
        if (e.status != EndorsementStatus.PENDING) {
            revert InvalidEndorsementStatus(endorsementId, e.status);
        }

        // 检查验证窗口
        if (block.timestamp > e.timestamp + VERIFICATION_WINDOW) {
            revert InvalidEndorsementStatus(endorsementId, e.status);
        }

        if (approved) {
            e.status = EndorsementStatus.VERIFIED;

            // 铸造 SBT 风格背书凭证给被背书人
            _mintCredential(endorsementId, e.target);
        } else {
            e.status = EndorsementStatus.REJECTED;
        }

        emit EndorsementVerified(endorsementId, msg.sender, approved);
    }

    /**
     * @inheritdoc IEndorsementPool
     * @notice 对虚假背书执行 Slash
     */
    function slashEndorsement(uint256 endorsementId, string calldata reason) external override onlyVerifier {
        Endorsement storage e = _endorsements[endorsementId];

        // 检查背书存在性
        if (e.timestamp == 0) {
            revert EndorsementNotFound(endorsementId);
        }

        // 检查状态（只能 Slash 待验证或已验证的背书）
        if (e.status != EndorsementStatus.PENDING && e.status != EndorsementStatus.VERIFIED) {
            revert InvalidEndorsementStatus(endorsementId, e.status);
        }

        // 更新状态
        e.status = EndorsementStatus.SLASHED;

        // 记录累计惩罚
        totalSlashed[e.endorser] += e.stake;

        emit EndorsementSlashed(endorsementId, e.endorser, e.stake, reason);
    }

    /*//////////////////////////////////////////////////////////////
                            SBT 凭证函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 铸造背书凭证（内部函数）
     * @param endorsementId 对应背书 ID
     * @param to 接收地址（被背书人）
     */
    function _mintCredential(uint256 endorsementId, address to) internal {
        _credentialIdCounter++;
        uint256 credentialId = _credentialIdCounter;

        _credentialHolder[credentialId] = to;
        _holderToCredentials[to].push(credentialId);
        _endorsementToCredential[endorsementId] = credentialId;
        _credentialToEndorsement[credentialId] = endorsementId;
    }

    /**
     * @notice 设置凭证元数据 URI
     * @param credentialId 凭证 ID
     * @param uri 元数据 URI
     */
    function setCredentialURI(uint256 credentialId, string calldata uri) external onlyOwner {
        if (_credentialHolder[credentialId] == address(0)) {
            revert EndorsementNotFound(credentialId);
        }
        _credentialURIs[credentialId] = uri;
    }

    /**
     * @notice 获取凭证持有者
     * @param credentialId 凭证 ID
     * @return 持有者地址
     */
    function holderOf(uint256 credentialId) external view returns (address) {
        return _credentialHolder[credentialId];
    }

    /**
     * @notice 获取用户持有的凭证数量
     * @param holder 持有者地址
     * @return 凭证数量
     */
    function credentialBalanceOf(address holder) external view returns (uint256) {
        return _holderToCredentials[holder].length;
    }

    /**
     * @notice 获取用户的所有凭证 ID
     * @param holder 持有者地址
     * @return 凭证 ID 数组
     */
    function getCredentialsOf(address holder) external view returns (uint256[] memory) {
        return _holderToCredentials[holder];
    }

    /**
     * @notice 获取凭证对应的背书 ID
     * @param credentialId 凭证 ID
     * @return 背书 ID
     */
    function getCredentialEndorsement(uint256 credentialId) external view returns (uint256) {
        return _credentialToEndorsement[credentialId];
    }

    /**
     * @notice 获取凭证元数据 URI
     * @param credentialId 凭证 ID
     * @return URI 字符串
     */
    function credentialURI(uint256 credentialId) external view returns (string memory) {
        return _credentialURIs[credentialId];
    }

    /**
     * @notice 检查凭证是否有效（对应背书已验证且未被 Slash）
     * @param credentialId 凭证 ID
     * @return 是否有效
     */
    function isCredentialValid(uint256 credentialId) external view returns (bool) {
        uint256 eid = _credentialToEndorsement[credentialId];
        if (eid == 0) return false;
        return _endorsements[eid].status == EndorsementStatus.VERIFIED;
    }

    /*//////////////////////////////////////////////////////////////
                            查询函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc IEndorsementPool
     */
    function getEndorsement(uint256 endorsementId) external view override returns (Endorsement memory) {
        Endorsement memory e = _endorsements[endorsementId];
        if (e.timestamp == 0) {
            revert EndorsementNotFound(endorsementId);
        }
        return e;
    }

    /**
     * @inheritdoc IEndorsementPool
     */
    function getEndorserEndorsements(address endorser) external view override returns (uint256[] memory) {
        return _endorserToIds[endorser];
    }

    /**
     * @inheritdoc IEndorsementPool
     */
    function getTargetEndorsements(address target) external view override returns (uint256[] memory) {
        return _targetToIds[target];
    }

    /**
     * @inheritdoc IEndorsementPool
     */
    function hasConflictOfInterest(address endorser, address target) public view override returns (bool) {
        // 检查显式注册的利益冲突
        if (conflictExpiry[endorser][target] > block.timestamp) {
            return true;
        }

        // 检查是否有大量未验证的重复背书（简单启发式检测）
        uint256[] memory ids = _endorserToIds[endorser];
        uint256 recentCount = 0;
        for (uint256 i = 0; i < ids.length; i++) {
            Endorsement memory e = _endorsements[ids[i]];
            if (e.target == target && block.timestamp - e.timestamp < CONFLICT_LOCK_PERIOD) {
                recentCount++;
                if (recentCount >= 3) {
                    return true;
                }
            }
        }

        return false;
    }

    /**
     * @notice 获取背书对应的凭证 ID
     * @param endorsementId 背书 ID
     * @return 凭证 ID（0 表示无凭证）
     */
    function getEndorsementCredential(uint256 endorsementId) external view returns (uint256) {
        return _endorsementToCredential[endorsementId];
    }

    /**
     * @notice 获取背书总数
     * @return 背书总数
     */
    function totalEndorsements() external view returns (uint256) {
        return _endorsementIdCounter;
    }

    /**
     * @notice 获取凭证总数
     * @return 凭证总数
     */
    function totalCredentials() external view returns (uint256) {
        return _credentialIdCounter;
    }

    /**
     * @notice 批量获取背书详情
     * @param endorsementIds 背书 ID 数组
     * @return 背书详情数组
     */
    function batchGetEndorsements(uint256[] calldata endorsementIds) external view returns (Endorsement[] memory) {
        Endorsement[] memory results = new Endorsement[](endorsementIds.length);
        for (uint256 i = 0; i < endorsementIds.length; i++) {
            results[i] = _endorsements[endorsementIds[i]];
        }
        return results;
    }
}
