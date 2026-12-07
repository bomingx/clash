function main(config) {
  if (!config || !Array.isArray(config["proxy-groups"])) {
    return config;
  }

  const allGroupNames = new Set(config["proxy-groups"].map((g) => g.name));

  // 1. 提取全量节点名
  let allProxyNames = Array.isArray(config.proxies)
    ? config.proxies.map((p) => (typeof p === "string" ? p : p && p.name)).filter(Boolean)
    : [];

  if (allProxyNames.length === 0) {
    const poolGroup = config["proxy-groups"].find(
      (g) => g.name === "所有-手动" || g.name === "所有-自动"
    );
    if (poolGroup && Array.isArray(poolGroup.proxies)) {
      allProxyNames = poolGroup.proxies.filter((n) => !allGroupNames.has(n));
    }
  }

  // 2. 各地区测速组正则
  const groupFilters = {
    "港台日新韩-自动": /(香港|HK|Hong\s?Kong|🇭🇰|台湾|台灣|TW|Taiwan|🇹🇼|日本|JP|东京|大阪|埼玉|Japan|🇯🇵|新加坡|SG|狮城|Singapore|🇸🇬|韩国|韓國|KR|首尔|春川|Korea|🇰🇷)/i,
    "香港-自动": /(香港|HK|Hong\s?Kong|🇭🇰)/i,
    "台湾-自动": /(台湾|台灣|TW|Taiwan|🇹🇼)/i,
    "日本-自动": /(日本|JP|东京|大阪|埼玉|Japan|🇯🇵)/i,
    "新加坡-自动": /(新加坡|SG|狮城|Singapore|🇸🇬)/i,
    "韩国-自动": /(韩国|韓國|KR|首尔|春川|Korea|🇰🇷)/i,
    "美国-自动": /(美国|US|纽约|波特兰|达拉斯|洛杉矶|圣何塞|西雅图|芝加哥|盐湖城|United\s?States|🇺🇸)/i,
    "德国-自动": /(德国|DE|法兰克福|Frankfurt|Germany|🇩🇪)/i
  };

  // 仅排除明确的港、台、日、新、韩、美、德标识
  const knownRegionRegex =
    /(香港|HK|Hong\s?Kong|🇭🇰|台湾|台灣|TW|Taiwan|🇹🇼|日本|JP|东京|大阪|埼玉|Japan|🇯🇵|新加坡|SG|狮城|Singapore|🇸🇬|韩国|韓國|KR|首尔|春川|Korea|🇰🇷|美国|US|纽约|波特兰|达拉斯|洛杉矶|圣何塞|西雅图|芝加哥|盐湖城|United\s?States|🇺🇸|德国|DE|法兰克福|Frankfurt|Germany|🇩🇪)/i;

  const resolvedRegionNodes = {};
  for (const [groupName, regex] of Object.entries(groupFilters)) {
    resolvedRegionNodes[groupName] = allProxyNames.filter((name) => regex.test(name));
  }

  // 仅保留未被上述地区匹配的剩余节点
  resolvedRegionNodes["其他-自动"] = allProxyNames.filter(
    (name) => !knownRegionRegex.test(name)
  );

  // 只保留确实有节点的测速组（“其他-自动”为空则直接隐藏，不塞全量也不塞 DIRECT）
  const validAutoGroups = new Set([
    "所有-自动",
    ...Object.keys(resolvedRegionNodes).filter((name) => resolvedRegionNodes[name].length > 0)
  ]);

  const allowedTargets = new Set([
    "DIRECT",
    "所有-手动",
    ...validAutoGroups,
    "REJECT"
  ]);

  config["proxy-groups"] = config["proxy-groups"]
    .filter((group) => {
      if (group.name === "国内") return false;
      if (group.type === "url-test" && !validAutoGroups.has(group.name)) {
        return false;
      }
      return true;
    })
    .map((group) => {
      delete group.filter;

      if (group.name === "所有-手动" || group.name === "所有-自动") {
        if (allProxyNames.length > 0) {
          group.proxies = [...allProxyNames];
        }
        return group;
      }

      if (group.type === "url-test" && resolvedRegionNodes[group.name]) {
        group.proxies = resolvedRegionNodes[group.name];
        return group;
      }

      if (group.type === "select") {
        if (group.name === "广告拦截") {
          group.proxies = ["REJECT", "DIRECT"];
          return group;
        }
        const ordered = ["DIRECT"];
        if (group.name === "Telegram" && validAutoGroups.has("新加坡-自动")) {
          ordered.push("新加坡-自动");
        }
        for (const target of allowedTargets) {
          if (target !== "DIRECT" && target !== "REJECT" && !ordered.includes(target)) {
            ordered.push(target);
          }
        }
        ordered.push("REJECT");
        group.proxies = ordered;
        return group;
      }

      return group;
    });

  return config;
}