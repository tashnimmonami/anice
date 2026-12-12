import branding from "../../config/branding.json";
import manifest from "../../package.json";
export const build = {
  name: branding.displayName,
  version: manifest.version,
  license: manifest.license,
};
