// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title PropChain
 * @dev Unified Property Registry + Transfer + Inheritance in ONE contract.
 *      Easier to deploy and test for prototype.
 */
contract PropChain {

    // ─── Enums ───────────────────────────────────────────────────────────────────
    enum InheritanceMode { NONE, NOMINEE, WILL, RULE_BASED }

    // ─── Structs ─────────────────────────────────────────────────────────────────
    struct Property {
        uint256 id;
        string  name;
        string  location;
        uint256 areaSqFt;
        string  ipfsCID;
        address owner;
        bool    exists;
        uint256 registeredAt;
    }

    struct TransferRecord {
        address from;
        address to;
        string  reason;
        uint256 timestamp;
    }

    struct Heir {
        address wallet;
        string  name;
        uint256 sharePercent;
        string  relation;
    }

    struct Inheritance {
        InheritanceMode mode;
        string  willCID;
        Heir[]  heirs;
        bool    executed;
        uint256 executedAt;
    }

    // ─── State ───────────────────────────────────────────────────────────────────
    address public admin;
    uint256 private _counter;

    mapping(uint256 => Property)        public properties;
    mapping(address => uint256[])       private _ownerIds;
    mapping(string  => bool)            private _cidUsed;
    mapping(uint256 => TransferRecord[]) private _history;
    mapping(uint256 => Inheritance)     private _inheritance;

    // ─── Events ──────────────────────────────────────────────────────────────────
    event PropertyRegistered(uint256 indexed id, address indexed owner, string name, uint256 timestamp);
    event OwnershipTransferred(uint256 indexed id, address indexed from, address indexed to, string reason, uint256 timestamp);
    event NomineeSet(uint256 indexed id, address nominee);
    event WillUploaded(uint256 indexed id, string cid);
    event InheritanceExecuted(uint256 indexed id, string mode, uint256 timestamp);

    // ─── Modifiers ───────────────────────────────────────────────────────────────
    modifier onlyAdmin() {
        require(msg.sender == admin, "Not admin");
        _;
    }

    modifier onlyOwner(uint256 id) {
        require(properties[id].exists, "Property not found");
        require(properties[id].owner == msg.sender, "Not property owner");
        _;
    }

    modifier exists(uint256 id) {
        require(properties[id].exists, "Property not found");
        _;
    }

    constructor() {
        admin = msg.sender;
    }

    // ════════════════════════════════════════════════════════════════════════════
    // REGISTRATION
    // ════════════════════════════════════════════════════════════════════════════

    function registerProperty(
        string memory _name,
        string memory _location,
        uint256 _areaSqFt,
        string memory _ipfsCID,
        address _owner
    ) external onlyAdmin returns (uint256) {
        require(bytes(_name).length > 0,     "Name required");
        require(bytes(_location).length > 0, "Location required");
        require(_areaSqFt > 0,               "Area must be > 0");
        require(_owner != address(0),        "Invalid owner");

        if (bytes(_ipfsCID).length > 0) {
            require(!_cidUsed[_ipfsCID], "Document already registered");
            _cidUsed[_ipfsCID] = true;
        }

        _counter++;
        uint256 newId = _counter;

        properties[newId] = Property({
            id:           newId,
            name:         _name,
            location:     _location,
            areaSqFt:     _areaSqFt,
            ipfsCID:      _ipfsCID,
            owner:        _owner,
            exists:       true,
            registeredAt: block.timestamp
        });

        _ownerIds[_owner].push(newId);

        emit PropertyRegistered(newId, _owner, _name, block.timestamp);
        return newId;
    }

    // ════════════════════════════════════════════════════════════════════════════
    // QUERIES
    // ════════════════════════════════════════════════════════════════════════════

    function getProperty(uint256 id) external view exists(id) returns (Property memory) {
        return properties[id];
    }

    function getMyProperties(address _owner) external view returns (Property[] memory) {
        uint256[] memory ids = _ownerIds[_owner];
        Property[] memory result = new Property[](ids.length);
        for (uint256 i = 0; i < ids.length; i++) {
            result[i] = properties[ids[i]];
        }
        return result;
    }

    function totalProperties() external view returns (uint256) {
        return _counter;
    }

    // ════════════════════════════════════════════════════════════════════════════
    // TRANSFER
    // ════════════════════════════════════════════════════════════════════════════

    function transferOwnership(
        uint256 id,
        address newOwner,
        string memory reason
    ) external onlyOwner(id) {
        require(newOwner != address(0),   "Invalid address");
        require(newOwner != msg.sender,   "Cannot transfer to yourself");
        require(bytes(reason).length > 0, "Reason required");
        require(!_inheritance[id].executed, "Inheritance already executed");

        address oldOwner = properties[id].owner;
        properties[id].owner = newOwner;

        _removeFromOwner(oldOwner, id);
        _ownerIds[newOwner].push(id);

        _history[id].push(TransferRecord({
            from:      oldOwner,
            to:        newOwner,
            reason:    reason,
            timestamp: block.timestamp
        }));

        emit OwnershipTransferred(id, oldOwner, newOwner, reason, block.timestamp);
    }

    function adminTransfer(
        uint256 id,
        address newOwner,
        string memory reason
    ) external onlyAdmin exists(id) {
        address oldOwner = properties[id].owner;
        properties[id].owner = newOwner;

        _removeFromOwner(oldOwner, id);
        _ownerIds[newOwner].push(id);

        _history[id].push(TransferRecord({
            from:      oldOwner,
            to:        newOwner,
            reason:    reason,
            timestamp: block.timestamp
        }));

        emit OwnershipTransferred(id, oldOwner, newOwner, reason, block.timestamp);
    }

    function getTransferHistory(uint256 id) external view exists(id) returns (TransferRecord[] memory) {
        return _history[id];
    }

    // ════════════════════════════════════════════════════════════════════════════
    // INHERITANCE
    // ════════════════════════════════════════════════════════════════════════════

    function assignNominee(
        uint256 id,
        address nomineeWallet,
        string memory nomineeName,
        string memory relation
    ) external onlyOwner(id) {
        require(!_inheritance[id].executed, "Inheritance already executed");
        require(nomineeWallet != address(0), "Invalid nominee");

        Inheritance storage inh = _inheritance[id];
        delete inh.heirs;
        inh.mode = InheritanceMode.NOMINEE;
        inh.heirs.push(Heir({
            wallet:       nomineeWallet,
            name:         nomineeName,
            sharePercent: 100,
            relation:     relation
        }));

        emit NomineeSet(id, nomineeWallet);
    }

    function uploadWill(
        uint256 id,
        string memory willCID,
        address[] memory heirWallets,
        string[] memory heirNames,
        uint256[] memory shares,
        string[] memory relations
    ) external onlyOwner(id) {
        require(!_inheritance[id].executed, "Inheritance already executed");
        require(bytes(willCID).length > 0, "CID required");
        require(heirWallets.length > 0, "At least 1 heir");
        require(heirWallets.length == shares.length, "Array mismatch");

        uint256 total = 0;
        for (uint256 i = 0; i < shares.length; i++) total += shares[i];
        require(total == 100, "Shares must total 100");

        Inheritance storage inh = _inheritance[id];
        delete inh.heirs;
        inh.mode    = InheritanceMode.WILL;
        inh.willCID = willCID;

        for (uint256 i = 0; i < heirWallets.length; i++) {
            inh.heirs.push(Heir({
                wallet:       heirWallets[i],
                name:         heirNames[i],
                sharePercent: shares[i],
                relation:     relations[i]
            }));
        }

        emit WillUploaded(id, willCID);
    }

    function executeInheritance(
        uint256 id,
        address[] memory legalHeirs,
        string[] memory heirNames,
        uint256[] memory shares,
        string[] memory relations
    ) external onlyAdmin exists(id) {
        require(!_inheritance[id].executed, "Already executed");

        Inheritance storage inh = _inheritance[id];

        if (inh.heirs.length == 0) {
            // Rule-based fallback
            require(legalHeirs.length > 0, "Provide legal heirs");
            uint256 total = 0;
            for (uint256 i = 0; i < shares.length; i++) total += shares[i];
            require(total == 100, "Shares must total 100");

            inh.mode = InheritanceMode.RULE_BASED;
            for (uint256 i = 0; i < legalHeirs.length; i++) {
                inh.heirs.push(Heir({
                    wallet:       legalHeirs[i],
                    name:         heirNames[i],
                    sharePercent: shares[i],
                    relation:     relations[i]
                }));
            }
        }

        // Transfer to primary heir (largest share)
        address primary = inh.heirs[0].wallet;
        uint256 maxShare = inh.heirs[0].sharePercent;
        for (uint256 i = 1; i < inh.heirs.length; i++) {
            if (inh.heirs[i].sharePercent > maxShare) {
                maxShare = inh.heirs[i].sharePercent;
                primary  = inh.heirs[i].wallet;
            }
        }

        address oldOwner = properties[id].owner;
        properties[id].owner = primary;
        _removeFromOwner(oldOwner, id);
        _ownerIds[primary].push(id);

        _history[id].push(TransferRecord({
            from:      oldOwner,
            to:        primary,
            reason:    "Inheritance",
            timestamp: block.timestamp
        }));

        inh.executed   = true;
        inh.executedAt = block.timestamp;

        string memory modeStr = inh.mode == InheritanceMode.NOMINEE ? "NOMINEE"
                              : inh.mode == InheritanceMode.WILL     ? "WILL"
                              : "RULE_BASED";

        emit InheritanceExecuted(id, modeStr, block.timestamp);
    }

    function getInheritance(uint256 id) external view exists(id) returns (
        uint8   mode,
        string memory willCID,
        bool    executed,
        uint256 executedAt,
        Heir[] memory heirs
    ) {
        Inheritance storage inh = _inheritance[id];
        return (uint8(inh.mode), inh.willCID, inh.executed, inh.executedAt, inh.heirs);
    }

    // ─── Internal ────────────────────────────────────────────────────────────────
    function _removeFromOwner(address owner, uint256 id) internal {
        uint256[] storage ids = _ownerIds[owner];
        for (uint256 i = 0; i < ids.length; i++) {
            if (ids[i] == id) {
                ids[i] = ids[ids.length - 1];
                ids.pop();
                break;
            }
        }
    }
}
