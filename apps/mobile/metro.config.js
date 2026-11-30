// Expo detecta automaticamente o monorepo (npm workspaces) e observa packages/engine.
const { getDefaultConfig } = require('expo/metro-config');
module.exports = getDefaultConfig(__dirname);
