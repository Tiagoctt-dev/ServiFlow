// Configuração do Metro (bundler do Expo). Docs: https://docs.expo.dev/guides/customizing-metro/
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

/**
 * O build ESM (.mjs) do SDK da Anthropic tem reexportações circulares que quebram em modo de
 * desenvolvimento: o Fast Refresh lê os exports antes do módulo terminar de carregar
 * ("Cannot read property 'BetaToolRunner' of undefined"). O build CommonJS (.js) do mesmo SDK
 * resolve o ciclo de forma preguiçosa, então forçamos esse build só para este pacote.
 */
const isAnthropicSdk = (name) => name === '@anthropic-ai/sdk' || name.startsWith('@anthropic-ai/sdk/');

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (isAnthropicSdk(moduleName)) {
    return context.resolveRequest(
      {
        ...context,
        isESMImport: false,
        unstable_conditionNames: (context.unstable_conditionNames ?? []).filter((c) => c !== 'import'),
      },
      moduleName,
      platform,
    );
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
