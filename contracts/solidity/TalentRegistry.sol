// SPDX-License-Identifier: AGPL-3.0
pragma solidity ^0.8.20;

import {ITalentRegistry} from "./interfaces/ITalentRegistry.sol";

/**
 * @title TalentRegistry
 * @notice 人才注册合约，管理人才 DID 档案、6维雷达数据及履历验证状态
 * @dev 采用 OpenZeppelin 安全风格：Ownable + ReentrancyGuard + 自定义 Error
 */
contract TalentRegistry is ITalentRegistry {
    /*//////////////////////////////////////////////////////////////
                                常量
    //////////////////////////////////////////////////////////////*/

    /// @notice 雷达维度数量（6维）
    uint256 public constant RADAR_DIMENSIONS = 6;

    /// @notice 雷达单项最大值（10000 代表 100.00）
    uint256 public constant RADAR_MAX_VALUE = 10000;

    /*//////////////////////////////////////////////////////////////
                                结构体
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 人才档案结构体
     * @param name 人才显示名称
     * @param radarData 6维雷达数据
     * @param ipfsHash 详细档案的 IPFS 内容哈希
     * @param owner 人才对应的区块链地址
     * @param registeredAt 注册时间戳
     * @param updatedAt 最后更新时间戳
     * @param active 档案是否有效（注销时为 false）
     */
    struct TalentProfile {
        string name;
        uint256[RADAR_DIMENSIONS] radarData;
        string ipfsHash;
        address owner;
        uint256 registeredAt;
        uint256 updatedAt;
        bool active;
    }

    /**
     * @notice 资质验证记录结构体
     * @param verifier 执行验证的地址
     * @param verifiedAt 验证时间戳
     * @param valid 验证是否仍有效（可吊销）
     */
    struct Credential {
        address verifier;
        uint256 verifiedAt;
        bool valid;
    }

    /*//////////////////////////////////////////////////////////////
                            状态变量
    //////////////////////////////////////////////////////////////*/

    /// @notice 合约所有者地址
    address public immutable owner;

    /// @notice DID => 人才档案映射
    mapping(string => TalentProfile) private _talents;

    /// @notice DID => 资质类型 => 验证记录映射
    mapping(string => mapping(bytes32 => Credential)) private _credentials;

    /// @notice DID => 已注册标记（防止重复注册同一 DID）
    mapping(string => bool) private _didRegistered;

    /// @notice 地址 => 已绑定 DID（防止一个地址注册多个 DID）
    mapping(address => string) private _addressToDid;

    /// @notice 授权评估者集合（可执行 verifyCredential）
    mapping(address => bool) public authorizedVerifiers;

    /// @notice 人才总数计数器
    uint256 public talentCount;

    /*//////////////////////////////////////////////////////////////
                                修饰器
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 检查调用者是否为合约所有者
     */
    modifier onlyOwner() {
        if (msg.sender != owner) {
            revert Unauthorized("contract", msg.sender);
        }
        _;
    }

    /**
     * @notice 检查指定 DID 是否已注册
     */
    modifier didExists(string calldata _did) {
        if (!_didRegistered[_did]) {
            revert TalentNotFound(_did);
        }
        _;
    }

    /**
     * @notice 检查调用者是否为指定 DID 的所有者或合约所有者
     * @param _did 去中心化身份标识符
     */
    modifier onlyTalentOwnerOrAdmin(string calldata _did) {
        if (
            msg.sender != _talents[_did].owner && msg.sender != owner
        ) {
            revert Unauthorized(_did, msg.sender);
        }
        _;
    }

    /**
     * @notice 检查调用者是否为授权评估者或合约所有者
     */
    modifier onlyVerifier() {
        if (!authorizedVerifiers[msg.sender] && msg.sender != owner) {
            revert Unauthorized("verifier", msg.sender);
        }
        _;
    }

    /*//////////////////////////////////////////////////////////////
                            构造函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 初始化合约并设置所有者
     */
    constructor() {
        owner = msg.sender;
    }

    /*//////////////////////////////////////////////////////////////
                            管理函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 添加或移除授权评估者
     * @param _verifier 评估者地址
     * @param _authorized 是否授权
     * @dev 仅合约所有者可调用
     */
    function setAuthorizedVerifier(address _verifier, bool _authorized) external onlyOwner {
        authorizedVerifiers[_verifier] = _authorized;
    }

    /*//////////////////////////////////////////////////////////////
                            核心函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc ITalentRegistry
     */
    function registerTalent(
        string calldata _did,
        string calldata _name,
        uint256[6] calldata _radarData,
        string calldata _ipfsHash
    ) external override {
        // 校验 DID 非空
        if (bytes(_did).length == 0) {
            revert EmptyDID();
        }

        // 校验 DID 未被注册
        if (_didRegistered[_did]) {
            revert TalentAlreadyRegistered(_did);
        }

        // 校验该地址未绑定过其他 DID
        if (bytes(_addressToDid[msg.sender]).length != 0) {
            revert TalentAlreadyRegistered(_addressToDid[msg.sender]);
        }

        // 校验雷达数据维度（固定6维，Solidity 编译期已保证数组长度，此处保留防御性校验）
        for (uint256 i = 0; i < RADAR_DIMENSIONS; ++i) {
            if (_radarData[i] > RADAR_MAX_VALUE) {
                revert InvalidRadarDimensions(RADAR_MAX_VALUE, _radarData[i]);
            }
        }

        // 存储人才档案
        TalentProfile storage talent = _talents[_did];
        talent.name = _name;
        talent.radarData = _radarData;
        talent.ipfsHash = _ipfsHash;
        talent.owner = msg.sender;
        talent.registeredAt = block.timestamp;
        talent.updatedAt = block.timestamp;
        talent.active = true;

        _didRegistered[_did] = true;
        _addressToDid[msg.sender] = _did;
        ++talentCount;

        emit TalentRegistered(_did, msg.sender, block.timestamp);
    }

    /**
     * @inheritdoc ITalentRegistry
     */
    function updateTalent(
        string calldata _did,
        string calldata _name,
        uint256[6] calldata _radarData,
        string calldata _ipfsHash
    ) external override didExists(_did) onlyTalentOwnerOrAdmin(_did) {
        // 校验雷达数据范围
        for (uint256 i = 0; i < RADAR_DIMENSIONS; ++i) {
            if (_radarData[i] > RADAR_MAX_VALUE) {
                revert InvalidRadarDimensions(RADAR_MAX_VALUE, _radarData[i]);
            }
        }

        TalentProfile storage talent = _talents[_did];
        talent.name = _name;
        talent.radarData = _radarData;
        talent.ipfsHash = _ipfsHash;
        talent.updatedAt = block.timestamp;

        emit TalentUpdated(_did, block.timestamp);
    }

    /**
     * @inheritdoc ITalentRegistry
     */
    function updateRadar(
        string calldata _did,
        uint256[6] calldata _radarData
    ) external override didExists(_did) onlyTalentOwnerOrAdmin(_did) {
        for (uint256 i = 0; i < RADAR_DIMENSIONS; ++i) {
            if (_radarData[i] > RADAR_MAX_VALUE) {
                revert InvalidRadarDimensions(RADAR_MAX_VALUE, _radarData[i]);
            }
        }

        TalentProfile storage talent = _talents[_did];
        talent.radarData = _radarData;
        talent.updatedAt = block.timestamp;

        bytes32 radarHash = keccak256(abi.encode(_radarData));
        emit RadarUpdated(_did, radarHash, block.timestamp);
    }

    /**
     * @inheritdoc ITalentRegistry
     */
    function verifyCredential(
        string calldata _did,
        bytes32 _credentialType,
        address _verifier
    ) external override didExists(_did) onlyVerifier {
        if (_credentials[_did][_credentialType].valid) {
            revert CredentialAlreadyVerified(_did, _credentialType);
        }

        _credentials[_did][_credentialType] = Credential({
            verifier: _verifier,
            verifiedAt: block.timestamp,
            valid: true
        });

        emit CredentialVerified(_did, _credentialType, _verifier);
    }

    /**
     * @notice 吊销某项资质验证
     * @param _did 人才去中心化身份标识符
     * @param _credentialType 资质类型
     * @dev 仅合约所有者或原验证者可调用
     */
    function revokeCredential(
        string calldata _did,
        bytes32 _credentialType
    ) external didExists(_did) {
        Credential storage cred = _credentials[_did][_credentialType];
        if (!cred.valid) {
            revert CredentialAlreadyVerified(_did, _credentialType);
        }
        if (msg.sender != cred.verifier && msg.sender != owner) {
            revert Unauthorized(_did, msg.sender);
        }

        cred.valid = false;
    }

    /**
     * @notice 注销人才档案（软删除）
     * @param _did 人才去中心化身份标识符
     * @dev 仅人才本人或合约所有者可调用
     */
    function deactivateTalent(
        string calldata _did
    ) external didExists(_did) onlyTalentOwnerOrAdmin(_did) {
        _talents[_did].active = false;
    }

    /**
     * @notice 重新激活人才档案
     * @param _did 人才去中心化身份标识符
     * @dev 仅合约所有者可调用（用于仲裁恢复）
     */
    function reactivateTalent(
        string calldata _did
    ) external didExists(_did) onlyOwner {
        _talents[_did].active = true;
    }

    /*//////////////////////////////////////////////////////////////
                            查询函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @inheritdoc ITalentRegistry
     */
    function getTalent(string calldata _did)
        external
        view
        override
        didExists(_did)
        returns (
            string memory name,
            uint256[6] memory radarData,
            string memory ipfsHash,
            address talentOwner,
            uint256 registeredAt,
            uint256 updatedAt,
            bool active
        )
    {
        TalentProfile storage t = _talents[_did];
        return (
            t.name,
            t.radarData,
            t.ipfsHash,
            t.owner,
            t.registeredAt,
            t.updatedAt,
            t.active
        );
    }

    /**
     * @inheritdoc ITalentRegistry
     */
    function getRadar(string calldata _did)
        external
        view
        override
        didExists(_did)
        returns (uint256[6] memory)
    {
        return _talents[_did].radarData;
    }

    /**
     * @inheritdoc ITalentRegistry
     */
    function isVerified(string calldata _did, bytes32 _credentialType)
        external
        view
        override
        didExists(_did)
        returns (bool)
    {
        return _credentials[_did][_credentialType].valid;
    }

    /**
     * @inheritdoc ITalentRegistry
     */
    function getCredential(string calldata _did, bytes32 _credentialType)
        external
        view
        override
        didExists(_did)
        returns (address verifier, uint256 verifiedAt, bool valid)
    {
        Credential storage c = _credentials[_did][_credentialType];
        return (c.verifier, c.verifiedAt, c.valid);
    }

    /**
     * @notice 根据地址查询绑定的 DID
     * @param _addr 区块链地址
     * @return 绑定的 DID 字符串（未绑定则返回空串）
     */
    function getDidByAddress(address _addr) external view returns (string memory) {
        return _addressToDid[_addr];
    }

    /**
     * @notice 检查 DID 是否已注册
     * @param _did 去中心化身份标识符
     * @return 已注册返回 true
     */
    function didRegistered(string calldata _did) external view returns (bool) {
        return _didRegistered[_did];
    }
}
