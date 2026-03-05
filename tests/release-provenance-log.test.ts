import { describe, expect, it } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;
const wallet2 = accounts.get("wallet_2")!;

// Helper: setup a project with contributor registry
function setupProject(name: string, caller: string): number {
  const reg = simnet.callPublicFn(
    "project-registry",
    "register-project",
    [
      Cl.stringAscii(name),
      Cl.stringAscii("A test project"),
      Cl.stringAscii("MIT"),
      Cl.stringAscii("https://github.com/test/" + name),
    ],
    caller
  );

  const projectId = (reg.result as any).value.value;

  simnet.callPublicFn(
    "contributor-authority-registry",
    "initialize-project-owner",
    [Cl.uint(projectId)],
    caller
  );

  return Number(projectId);
}

const sampleHash = new Uint8Array(32).fill(0xab);

describe("Release & Provenance Log Contract", () => {
  describe("publish-release", () => {
    it("should publish an initial release", () => {
      const pid = setupProject("rel-pub-proj", deployer);

      const { result } = simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.buffer(sampleHash),
          Cl.uint(0), // no parent (initial release)
          Cl.stringAscii("Initial release"),
        ],
        deployer
      );
      expect(result).toBeOk(Cl.uint(1));
    });

    it("should publish a subsequent release with parent", () => {
      const pid = setupProject("rel-parent-proj", deployer);

      simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.buffer(sampleHash),
          Cl.uint(0),
          Cl.stringAscii("Initial release"),
        ],
        deployer
      );

      const newHash = new Uint8Array(32).fill(0xcd);
      const { result } = simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v2.0.0"),
          Cl.buffer(newHash),
          Cl.uint(1), // parent is v1.0.0
          Cl.stringAscii("Major update"),
        ],
        deployer
      );
      expect(result).toBeOk(Cl.uint(2));
    });

    it("should reject release for non-existent project", () => {
      const { result } = simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(999),
          Cl.stringAscii("v1.0.0"),
          Cl.buffer(sampleHash),
          Cl.uint(0),
          Cl.stringAscii("Release"),
        ],
        deployer
      );
      expect(result).toBeErr(Cl.uint(501)); // ERR-PROJECT-NOT-FOUND
    });

    it("should reject unauthorized release", () => {
      const pid = setupProject("rel-unauth-proj", deployer);

      const { result } = simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.buffer(sampleHash),
          Cl.uint(0),
          Cl.stringAscii("Unauthorized release"),
        ],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(500)); // ERR-NOT-AUTHORIZED
    });

    it("should reject empty release tag", () => {
      const pid = setupProject("rel-empty-tag", deployer);

      const { result } = simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii(""),
          Cl.buffer(sampleHash),
          Cl.uint(0),
          Cl.stringAscii("Release"),
        ],
        deployer
      );
      expect(result).toBeErr(Cl.uint(503)); // ERR-INVALID-RELEASE-TAG
    });

    it("should reject duplicate release tag for same project", () => {
      const pid = setupProject("rel-dup-tag-proj", deployer);

      simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.buffer(sampleHash),
          Cl.uint(0),
          Cl.stringAscii("First release"),
        ],
        deployer
      );

      const newHash = new Uint8Array(32).fill(0xef);
      const { result } = simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.buffer(newHash),
          Cl.uint(0),
          Cl.stringAscii("Duplicate release"),
        ],
        deployer
      );
      expect(result).toBeErr(Cl.uint(504)); // ERR-RELEASE-TAG-EXISTS
    });

    it("should reject release with non-existent parent", () => {
      const pid = setupProject("rel-no-parent-proj", deployer);

      const { result } = simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.buffer(sampleHash),
          Cl.uint(999), // parent doesn't exist
          Cl.stringAscii("Release"),
        ],
        deployer
      );
      expect(result).toBeErr(Cl.uint(505)); // ERR-PARENT-NOT-FOUND
    });

    it("should allow maintainer to publish release", () => {
      const pid = setupProject("rel-maint-proj", deployer);

      simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(pid), Cl.standardPrincipal(wallet1), Cl.stringAscii("maintainer")],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.buffer(sampleHash),
          Cl.uint(0),
          Cl.stringAscii("Release by maintainer"),
        ],
        wallet1
      );
      expect(result).toBeOk(Cl.uint(1));
    });

    it("should auto-increment release IDs", () => {
      const pid = setupProject("rel-auto-id-proj", deployer);

      const { result: r1 } = simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.buffer(sampleHash),
          Cl.uint(0),
          Cl.stringAscii("Release 1"),
        ],
        deployer
      );
      expect(r1).toBeOk(Cl.uint(1));

      const hash2 = new Uint8Array(32).fill(0xbc);
      const { result: r2 } = simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v2.0.0"),
          Cl.buffer(hash2),
          Cl.uint(1),
          Cl.stringAscii("Release 2"),
        ],
        deployer
      );
      expect(r2).toBeOk(Cl.uint(2));
    });
  });

  describe("update-release-notes", () => {
    it("should allow issuer to update release notes", () => {
      const pid = setupProject("rel-upd-notes-proj", deployer);

      simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.buffer(sampleHash),
          Cl.uint(0),
          Cl.stringAscii("Original notes"),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "release-provenance-log",
        "update-release-notes",
        [Cl.uint(1), Cl.stringAscii("Updated release notes with more detail")],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should reject update for non-existent release", () => {
      const { result } = simnet.callPublicFn(
        "release-provenance-log",
        "update-release-notes",
        [Cl.uint(999), Cl.stringAscii("Updated notes")],
        deployer
      );
      expect(result).toBeErr(Cl.uint(502)); // ERR-RELEASE-NOT-FOUND
    });

    it("should reject update by unauthorized user", () => {
      const pid = setupProject("rel-upd-unauth-proj", deployer);

      simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.buffer(sampleHash),
          Cl.uint(0),
          Cl.stringAscii("Original notes"),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "release-provenance-log",
        "update-release-notes",
        [Cl.uint(1), Cl.stringAscii("Hacked notes")],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(500)); // ERR-NOT-AUTHORIZED
    });

    it("should allow project manager to update notes even if not issuer", () => {
      const pid = setupProject("rel-mgr-notes-proj", deployer);

      // Add wallet1 as maintainer
      simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(pid), Cl.standardPrincipal(wallet1), Cl.stringAscii("maintainer")],
        deployer
      );

      // Maintainer publishes release
      simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.buffer(sampleHash),
          Cl.uint(0),
          Cl.stringAscii("Maintainer release"),
        ],
        wallet1
      );

      // Owner (deployer) updates notes despite not being the issuer
      const { result } = simnet.callPublicFn(
        "release-provenance-log",
        "update-release-notes",
        [Cl.uint(1), Cl.stringAscii("Owner-updated notes")],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });
  });

  describe("read-only functions", () => {
    it("should get release by ID", () => {
      const pid = setupProject("rel-get-proj", deployer);

      simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.buffer(sampleHash),
          Cl.uint(0),
          Cl.stringAscii("Test release"),
        ],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        "release-provenance-log",
        "get-release",
        [Cl.uint(1)],
        deployer
      );

      const releaseData = (result as any).value.data;
      expect(releaseData["project-id"]).toStrictEqual(Cl.uint(pid));
      expect(releaseData["release-tag"]).toStrictEqual(Cl.stringAscii("v1.0.0"));
      expect(releaseData["release-notes"]).toStrictEqual(Cl.stringAscii("Test release"));
      expect(releaseData["parent-release-id"]).toStrictEqual(Cl.uint(0));
      expect(releaseData["issuer"]).toStrictEqual(Cl.standardPrincipal(deployer));
    });

    it("should return none for non-existent release", () => {
      const { result } = simnet.callReadOnlyFn(
        "release-provenance-log",
        "get-release",
        [Cl.uint(999)],
        deployer
      );
      expect(result).toBeNone();
    });

    it("should get release by project tag", () => {
      const pid = setupProject("rel-tag-lookup-proj", deployer);

      simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.buffer(sampleHash),
          Cl.uint(0),
          Cl.stringAscii("Release"),
        ],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        "release-provenance-log",
        "get-release-by-tag",
        [Cl.uint(pid), Cl.stringAscii("v1.0.0")],
        deployer
      );
      expect(result).toBeSome(
        Cl.tuple({ "release-id": Cl.uint(1) })
      );
    });

    it("should track release count per project", () => {
      const pid = setupProject("rel-count-proj", deployer);

      const { result: initial } = simnet.callReadOnlyFn(
        "release-provenance-log",
        "get-release-count",
        [Cl.uint(pid)],
        deployer
      );
      expect(initial).toBeTuple({ count: Cl.uint(0) });

      simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.buffer(sampleHash),
          Cl.uint(0),
          Cl.stringAscii("Release 1"),
        ],
        deployer
      );

      const hash2 = new Uint8Array(32).fill(0xcd);
      simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v2.0.0"),
          Cl.buffer(hash2),
          Cl.uint(1),
          Cl.stringAscii("Release 2"),
        ],
        deployer
      );

      const { result: afterTwo } = simnet.callReadOnlyFn(
        "release-provenance-log",
        "get-release-count",
        [Cl.uint(pid)],
        deployer
      );
      expect(afterTwo).toBeTuple({ count: Cl.uint(2) });
    });

    it("should get latest release for a project", () => {
      const pid = setupProject("rel-latest-proj", deployer);

      simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.buffer(sampleHash),
          Cl.uint(0),
          Cl.stringAscii("Release 1"),
        ],
        deployer
      );

      const hash2 = new Uint8Array(32).fill(0xcd);
      simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v2.0.0"),
          Cl.buffer(hash2),
          Cl.uint(1),
          Cl.stringAscii("Latest release"),
        ],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        "release-provenance-log",
        "get-latest-release",
        [Cl.uint(pid)],
        deployer
      );

      const releaseData = (result as any).value.data;
      expect(releaseData["release-tag"]).toStrictEqual(Cl.stringAscii("v2.0.0"));
      expect(releaseData["release-notes"]).toStrictEqual(Cl.stringAscii("Latest release"));
    });

    it("should get parent release (provenance chain)", () => {
      const pid = setupProject("rel-prov-proj", deployer);

      simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.buffer(sampleHash),
          Cl.uint(0),
          Cl.stringAscii("Parent release"),
        ],
        deployer
      );

      const hash2 = new Uint8Array(32).fill(0xcd);
      simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v2.0.0"),
          Cl.buffer(hash2),
          Cl.uint(1),
          Cl.stringAscii("Child release"),
        ],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        "release-provenance-log",
        "get-parent-release",
        [Cl.uint(2)],
        deployer
      );

      const parentData = (result as any).value.data;
      expect(parentData["release-tag"]).toStrictEqual(Cl.stringAscii("v1.0.0"));
    });

    it("should return none for parent of initial release", () => {
      const pid = setupProject("rel-no-parent", deployer);

      simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.buffer(sampleHash),
          Cl.uint(0),
          Cl.stringAscii("Initial release"),
        ],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        "release-provenance-log",
        "get-parent-release",
        [Cl.uint(1)],
        deployer
      );
      expect(result).toBeNone();
    });

    it("should check release-exists correctly", () => {
      const { result: before } = simnet.callReadOnlyFn(
        "release-provenance-log",
        "release-exists",
        [Cl.uint(1)],
        deployer
      );
      expect(before).toBeBool(false);

      const pid = setupProject("rel-exists-proj", deployer);

      simnet.callPublicFn(
        "release-provenance-log",
        "publish-release",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.buffer(sampleHash),
          Cl.uint(0),
          Cl.stringAscii("Release"),
        ],
        deployer
      );

      const { result: after } = simnet.callReadOnlyFn(
        "release-provenance-log",
        "release-exists",
        [Cl.uint(1)],
        deployer
      );
      expect(after).toBeBool(true);
    });
  });
});
