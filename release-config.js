// Fixed trust policy. Never derive the expected identity from a mirror,
// incoming build metadata or the environment of a fork.
export const repository = "z2bguoguo/LiveWeave";
export const repositoryId = "1512232524";
export const workflowRef =
  repository + "/.github/workflows/build.yml@refs/heads/main";
export const releases = "https://github.com/" + repository + "/releases/";
export const releaseApi =
  "https://api.github.com/repos/" + repository + "/releases/latest";
export const archiveName = "LiveWeave-Windows-x64.zip";
export const maxArchiveSize = 256 * 1024 * 1024;
export const signatureFile = "release.sig";
export const signerIdentity = new RegExp(
  "^" + ("https://github.com/" + workflowRef).replaceAll(".", "[.]") + "$",
);
export function assertPublisher(env) {
  if (
    env.GITHUB_REPOSITORY_ID !== repositoryId ||
    env.GITHUB_WORKFLOW_REF !== workflowRef ||
    env.GITHUB_EVENT_NAME !== "push"
  )
    throw Error("仅允许 LiveWeave 主分支发布任务签名");
}
export function archiveUrl(number) {
  if (!Number.isSafeInteger(number) || number < 1)
    throw Error("发布版本不匹配");
  return releases + "download/build-" + number + "/" + archiveName;
}
