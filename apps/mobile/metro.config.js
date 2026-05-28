const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, "../..");
const mobileNodeModules = path.resolve(projectRoot, "node_modules");

const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];
config.resolver.disableHierarchicalLookup = true;
config.resolver.nodeModulesPaths = [mobileNodeModules, path.resolve(workspaceRoot, "node_modules")];
config.resolver.extraNodeModules = {
  react: path.resolve(mobileNodeModules, "react"),
  "react-native": path.resolve(mobileNodeModules, "react-native")
};

module.exports = config;
