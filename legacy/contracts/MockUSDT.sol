// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract MockUSDT {
  string public name;
  string public symbol;
  uint8 public constant decimals = 6;
  uint256 public totalSupply;
  address public owner;

  mapping(address => uint256) public balanceOf;
  mapping(address => mapping(address => uint256)) public allowance;

  event Transfer(address indexed from, address indexed to, uint256 value);
  event Approval(address indexed owner, address indexed spender, uint256 value);
  event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

  modifier onlyOwner() {
    require(msg.sender == owner, "Only owner");
    _;
  }

  constructor(
    string memory tokenName,
    string memory tokenSymbol,
    uint256 initialSupply
  ) {
    owner = msg.sender;
    name = tokenName;
    symbol = tokenSymbol;
    _mint(msg.sender, initialSupply);
  }

  function transfer(address to, uint256 value) external returns (bool) {
    _transfer(msg.sender, to, value);
    return true;
  }

  function approve(address spender, uint256 value) external returns (bool) {
    allowance[msg.sender][spender] = value;
    emit Approval(msg.sender, spender, value);
    return true;
  }

  function transferFrom(address from, address to, uint256 value) external returns (bool) {
    uint256 currentAllowance = allowance[from][msg.sender];

    require(currentAllowance >= value, "Allowance exceeded");

    allowance[from][msg.sender] = currentAllowance - value;
    emit Approval(from, msg.sender, allowance[from][msg.sender]);

    _transfer(from, to, value);
    return true;
  }

  function mint(address to, uint256 value) external onlyOwner returns (bool) {
    _mint(to, value);
    return true;
  }

  function transferOwnership(address newOwner) external onlyOwner {
    require(newOwner != address(0), "Zero address");
    address previousOwner = owner;
    owner = newOwner;
    emit OwnershipTransferred(previousOwner, newOwner);
  }

  function _transfer(address from, address to, uint256 value) internal {
    require(to != address(0), "Zero address");
    require(balanceOf[from] >= value, "Insufficient balance");

    balanceOf[from] -= value;
    balanceOf[to] += value;

    emit Transfer(from, to, value);
  }

  function _mint(address to, uint256 value) internal {
    require(to != address(0), "Zero address");

    totalSupply += value;
    balanceOf[to] += value;

    emit Transfer(address(0), to, value);
  }
}
