// SPDX-License-Identifier: AGPL-3.0
pragma solidity ^0.8.20;

/**
 * @title ITalentRegistry
 * @notice 人才注册表接口，定义人才档案与雷达数据的标准交互方法
 * @dev 用于去中心化人才网络中的身份注册、雷达维度管理及履历验证
 */
interface ITalentRegistry {
    /*//////////////////////////////////////////////////////////////
                                事件定义
    //////////////////////////////////////////////////////////////*/

    /// @notice 当新人才成功注册时触发
    /// @param did 人才的去中心化身份标识
    /// @param owner 人才地址
    /// @param timestamp 注册时间戳
    event TalentRegistered(string indexed did, address indexed owner, uint256 timestamp);

    /// @notice 当人才档案更新时触发
    /// @param did 人才的去中心化身份标识
    /// @param timestamp 更新时间戳
    event TalentUpdated(string indexed did, uint256 timestamp);

    /// @notice 当人才雷达数据更新时触发
    /// @param did 人才的去中心化身份标识
    /// @param radarHash 雷达数据的校验哈希
    /// @param timestamp 更新时间戳
    event RadarUpdated(string indexed did, bytes32 radarHash, uint256 timestamp);

    /// @notice 当某项履历/资质被验证时触发
    /// @param did 人才的去中心化身份标识
    /// @param credentialType 资质类型标识符
    /// @param verifier 验证者地址
    event CredentialVerified(
        string indexed did,
        bytes32 indexed credentialType,
        address indexed verifier
    );

    /*//////////////////////////////////////////////////////////////
                                错误定义
    //////////////////////////////////////////////////////////////*/

    /// @notice 当 DID 已存在时抛出
    error TalentAlreadyRegistered(string did);

    /// @notice 当 DID 不存在时抛出
    error TalentNotFound(string did);

    /// @notice 当调用者非人才本人或授权方时抛出
    error Unauthorized(string did, address caller);

    /// @notice 当雷达数据维度非法时抛出
    error InvalidRadarDimensions(uint256 expected, uint256 actual);

    /// @notice 当 DID 字符串为空时抛出
    error EmptyDID();

    /// @notice 当资质已被验证过时抛出
    error CredentialAlreadyVerified(string did, bytes32 credentialType);

    /*//////////////////////////////////////////////////////////////
                                核心函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 注册新人才档案
     * @param _did 去中心化身份标识符（唯一）
     * @param _name 人才显示名称
     * @param _radarData 6维雷达数据数组（每项为 0-10000，代表 0.00-100.00）
     * @param _ipfsHash 人才详细档案的 IPFS 内容哈希
     * @dev 每个地址只能注册一次 DID，DID 全局唯一
     */
    function registerTalent(
        string calldata _did,
        string calldata _name,
        uint256[6] calldata _radarData,
        string calldata _ipfsHash
    ) external;

    /**
     * @notice 更新已有人才档案
     * @param _did 去中心化身份标识符
     * @param _name 更新后的显示名称
     * @param _radarData 更新后的6维雷达数据
     * @param _ipfsHash 更新后的 IPFS 内容哈希
     * @dev 仅人才本人或授权管理者可调用
     */
    function updateTalent(
        string calldata _did,
        string calldata _name,
        uint256[6] calldata _radarData,
        string calldata _ipfsHash
    ) external;

    /**
     * @notice 仅更新雷达数据
     * @param _did 去中心化身份标识符
     * @param _radarData 新的6维雷达数据
     * @dev 适用于评估后雷达维度的批量更新
     */
    function updateRadar(string calldata _did, uint256[6] calldata _radarData) external;

    /**
     * @notice 验证人才的某项履历或资质
     * @param _did 人才去中心化身份标识符
     * @param _credentialType 资质类型（如学历、技能证书、工作经历等）
     * @param _verifier 验证者地址（由合约或外部预言机提供）
     * @dev 通常由授权评估者或预言机调用
     */
    function verifyCredential(
        string calldata _did,
        bytes32 _credentialType,
        address _verifier
    ) external;

    /*//////////////////////////////////////////////////////////////
                            查询函数
    //////////////////////////////////////////////////////////////*/

    /**
     * @notice 获取人才档案信息
     * @param _did 去中心化身份标识符
     * @return name 人才显示名称
     * @return radarData 6维雷达数据
     * @return ipfsHash 档案 IPFS 哈希
     * @return owner 人才对应地址
     * @return registeredAt 注册时间戳
     * @return updatedAt 最后更新时间戳
     * @return active 档案是否有效
     */
    function getTalent(string calldata _did)
        external
        view
        returns (
            string memory name,
            uint256[6] memory radarData,
            string memory ipfsHash,
            address owner,
            uint256 registeredAt,
            uint256 updatedAt,
            bool active
        );

    /**
     * @notice 获取人才雷达数据
     * @param _did 去中心化身份标识符
     * @return 6维雷达数据数组
     */
    function getRadar(string calldata _did) external view returns (uint256[6] memory);

    /**
     * @notice 检查某项资质是否已被验证
     * @param _did 人才去中心化身份标识符
     * @param _credentialType 资质类型
     * @return 若已验证返回 true，否则返回 false
     */
    function isVerified(string calldata _did, bytes32 _credentialType)
        external
        view
        returns (bool);

    /**
     * @notice 获取指定资质的验证详情
     * @param _did 人才去中心化身份标识符
     * @param _credentialType 资质类型
     * @return verifier 验证者地址
     * @return verifiedAt 验证时间戳
     * @return valid 验证是否仍然有效
     */
    function getCredential(string calldata _did, bytes32 _credentialType)
        external
        view
        returns (address verifier, uint256 verifiedAt, bool valid);
}
