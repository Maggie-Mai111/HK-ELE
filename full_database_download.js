(function(){
  for (const [id, release] of [
    ["download-full-database", globalThis.HKELE_FULL_DATABASE],
    ["download-familiar-database", globalThis.HKELE_FAMILIAR_DATABASE],
  ]) {
    const button = document.getElementById(id);
    const label = button.textContent;
    button.addEventListener("click", async () => {
      button.disabled = true;
      button.textContent = "Preparing download…";
      try {
        if ((await globalThis.HKELE_STATIC_API.manifest()).metadata.data_version !== release.dataVersion) throw new Error("Generation mismatch");
        const link = document.createElement("a");
        link.href = release.assetPath + "?v=" + release.sha256.slice(0,16);
        link.download = release.filename;
        link.click();
        button.textContent = label;
      } catch {
        button.textContent = label + " · Try again";
      } finally {
        button.disabled = false;
      }
    });
  }
})();
