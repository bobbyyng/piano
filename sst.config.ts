/// <reference path="./.sst/platform/config.d.ts" />

export default $config({
  app(input) {
    return {
      name: "bobby-piano-site",
      removal: "remove",
      protect: ["prod"].includes(input?.stage),
      home: "aws",
    };
  },
  async run() {
    new sst.aws.Astro("BobbyPianoSite", {
      domain: {
        name: "piano.bobbyyeung.com",
        dns: false,
        cert: "arn:aws:acm:us-east-1:199445910071:certificate/618cf29a-49c9-41c8-9006-fb1002c3ad65"
      }
    });
  },
});
