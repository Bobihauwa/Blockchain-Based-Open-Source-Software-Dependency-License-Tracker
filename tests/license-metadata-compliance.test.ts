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

describe("License Metadata & Compliance Contract", () => {
  describe("register-known-license", () => {
    it("should register a known license type", () => {
      const { result } = simnet.callPublicFn(
        "license-metadata-compliance",
        "register-known-license",
        [Cl.stringAscii("MIT"), Cl.bool(false), Cl.bool(true)],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should reject registration by non-contract-owner", () => {
      const { result } = simnet.callPublicFn(
        "license-metadata-compliance",
        "register-known-license",
        [Cl.stringAscii("MIT"), Cl.bool(false), Cl.bool(true)],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(400)); // ERR-NOT-AUTHORIZED
    });

    it("should reject empty license type", () => {
      const { result } = simnet.callPublicFn(
        "license-metadata-compliance",
        "register-known-license",
        [Cl.stringAscii(""), Cl.bool(false), Cl.bool(true)],
        deployer
      );
      expect(result).toBeErr(Cl.uint(405)); // ERR-INVALID-LICENSE-TYPE
    });
  });

  describe("set-compatibility-rule", () => {
    it("should set a compatibility rule between two licenses", () => {
      const { result } = simnet.callPublicFn(
        "license-metadata-compliance",
        "set-compatibility-rule",
        [Cl.stringAscii("MIT"), Cl.stringAscii("Apache-2.0"), Cl.bool(true)],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should set an incompatibility rule", () => {
      const { result } = simnet.callPublicFn(
        "license-metadata-compliance",
        "set-compatibility-rule",
        [Cl.stringAscii("GPL-3.0"), Cl.stringAscii("MIT"), Cl.bool(false)],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should reject rule setting by non-contract-owner", () => {
      const { result } = simnet.callPublicFn(
        "license-metadata-compliance",
        "set-compatibility-rule",
        [Cl.stringAscii("MIT"), Cl.stringAscii("BSD-2"), Cl.bool(true)],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(400)); // ERR-NOT-AUTHORIZED
    });
  });

  describe("set-license", () => {
    it("should set license metadata for a project release", () => {
      const pid = setupProject("lic-set-proj", deployer);

      const { result } = simnet.callPublicFn(
        "license-metadata-compliance",
        "set-license",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii(""),
        ],
        deployer
      );
      expect(result).toBeOk(Cl.uint(1));
    });

    it("should reject license for non-existent project", () => {
      const { result } = simnet.callPublicFn(
        "license-metadata-compliance",
        "set-license",
        [
          Cl.uint(999),
          Cl.stringAscii("v1.0.0"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii(""),
        ],
        deployer
      );
      expect(result).toBeErr(Cl.uint(401)); // ERR-PROJECT-NOT-FOUND
    });

    it("should reject unauthorized license setting", () => {
      const pid = setupProject("lic-unauth-proj", deployer);

      const { result } = simnet.callPublicFn(
        "license-metadata-compliance",
        "set-license",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii(""),
        ],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(400)); // ERR-NOT-AUTHORIZED
    });

    it("should reject duplicate license for same project-release", () => {
      const pid = setupProject("lic-dup-proj", deployer);

      simnet.callPublicFn(
        "license-metadata-compliance",
        "set-license",
        [Cl.uint(pid), Cl.stringAscii("v1.0.0"), Cl.stringAscii("MIT"), Cl.stringAscii("")],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "license-metadata-compliance",
        "set-license",
        [Cl.uint(pid), Cl.stringAscii("v1.0.0"), Cl.stringAscii("Apache-2.0"), Cl.stringAscii("")],
        deployer
      );
      expect(result).toBeErr(Cl.uint(402)); // ERR-LICENSE-EXISTS
    });

    it("should reject empty license type", () => {
      const pid = setupProject("lic-empty-proj", deployer);

      const { result } = simnet.callPublicFn(
        "license-metadata-compliance",
        "set-license",
        [Cl.uint(pid), Cl.stringAscii("v1.0.0"), Cl.stringAscii(""), Cl.stringAscii("")],
        deployer
      );
      expect(result).toBeErr(Cl.uint(405)); // ERR-INVALID-LICENSE-TYPE
    });

    it("should allow different releases with different licenses", () => {
      const pid = setupProject("lic-multi-rel-proj", deployer);

      const { result: r1 } = simnet.callPublicFn(
        "license-metadata-compliance",
        "set-license",
        [Cl.uint(pid), Cl.stringAscii("v1.0.0"), Cl.stringAscii("MIT"), Cl.stringAscii("")],
        deployer
      );
      expect(r1).toBeOk(Cl.uint(1));

      const { result: r2 } = simnet.callPublicFn(
        "license-metadata-compliance",
        "set-license",
        [Cl.uint(pid), Cl.stringAscii("v2.0.0"), Cl.stringAscii("Apache-2.0"), Cl.stringAscii("With commercial exception")],
        deployer
      );
      expect(r2).toBeOk(Cl.uint(2));
    });

    it("should allow maintainer to set license", () => {
      const pid = setupProject("lic-maint-proj", deployer);

      simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(pid), Cl.standardPrincipal(wallet1), Cl.stringAscii("maintainer")],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "license-metadata-compliance",
        "set-license",
        [Cl.uint(pid), Cl.stringAscii("v1.0.0"), Cl.stringAscii("MIT"), Cl.stringAscii("")],
        wallet1
      );
      expect(result).toBeOk(Cl.uint(1));
    });
  });

  describe("update-compliance-status", () => {
    it("should update compliance status", () => {
      const pid = setupProject("lic-comp-proj", deployer);

      simnet.callPublicFn(
        "license-metadata-compliance",
        "set-license",
        [Cl.uint(pid), Cl.stringAscii("v1.0.0"), Cl.stringAscii("MIT"), Cl.stringAscii("")],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "license-metadata-compliance",
        "update-compliance-status",
        [Cl.uint(pid), Cl.stringAscii("v1.0.0"), Cl.stringAscii("ok")],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should reject invalid compliance status", () => {
      const pid = setupProject("lic-inv-status", deployer);

      simnet.callPublicFn(
        "license-metadata-compliance",
        "set-license",
        [Cl.uint(pid), Cl.stringAscii("v1.0.0"), Cl.stringAscii("MIT"), Cl.stringAscii("")],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "license-metadata-compliance",
        "update-compliance-status",
        [Cl.uint(pid), Cl.stringAscii("v1.0.0"), Cl.stringAscii("invalid")],
        deployer
      );
      expect(result).toBeErr(Cl.uint(404)); // ERR-INVALID-COMPLIANCE-STATUS
    });

    it("should reject update for non-existent license", () => {
      const { result } = simnet.callPublicFn(
        "license-metadata-compliance",
        "update-compliance-status",
        [Cl.uint(999), Cl.stringAscii("v1.0.0"), Cl.stringAscii("ok")],
        deployer
      );
      expect(result).toBeErr(Cl.uint(403)); // ERR-LICENSE-NOT-FOUND
    });

    it("should support all valid compliance statuses", () => {
      const statuses = ["ok", "conflict", "warning", "unchecked"];

      for (let i = 0; i < statuses.length; i++) {
        const pid = setupProject(`lic-status-${i}`, deployer);

        simnet.callPublicFn(
          "license-metadata-compliance",
          "set-license",
          [Cl.uint(pid), Cl.stringAscii("v1.0.0"), Cl.stringAscii("MIT"), Cl.stringAscii("")],
          deployer
        );

        const { result } = simnet.callPublicFn(
          "license-metadata-compliance",
          "update-compliance-status",
          [Cl.uint(pid), Cl.stringAscii("v1.0.0"), Cl.stringAscii(statuses[i])],
          deployer
        );
        expect(result).toBeOk(Cl.bool(true));
      }
    });
  });

  describe("update-license-type", () => {
    it("should update license type for a release", () => {
      const pid = setupProject("lic-upd-type", deployer);

      simnet.callPublicFn(
        "license-metadata-compliance",
        "set-license",
        [Cl.uint(pid), Cl.stringAscii("v1.0.0"), Cl.stringAscii("MIT"), Cl.stringAscii("")],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "license-metadata-compliance",
        "update-license-type",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.stringAscii("Apache-2.0"),
          Cl.stringAscii("Changed license"),
        ],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should reset compliance status to unchecked on license change", () => {
      const pid = setupProject("lic-reset-comp", deployer);

      simnet.callPublicFn(
        "license-metadata-compliance",
        "set-license",
        [Cl.uint(pid), Cl.stringAscii("v1.0.0"), Cl.stringAscii("MIT"), Cl.stringAscii("")],
        deployer
      );

      simnet.callPublicFn(
        "license-metadata-compliance",
        "update-compliance-status",
        [Cl.uint(pid), Cl.stringAscii("v1.0.0"), Cl.stringAscii("ok")],
        deployer
      );

      simnet.callPublicFn(
        "license-metadata-compliance",
        "update-license-type",
        [Cl.uint(pid), Cl.stringAscii("v1.0.0"), Cl.stringAscii("GPL-3.0"), Cl.stringAscii("")],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        "license-metadata-compliance",
        "get-license",
        [Cl.uint(pid), Cl.stringAscii("v1.0.0")],
        deployer
      );

      const licData = (result as any).value.data;
      expect(licData["compliance-status"]).toStrictEqual(Cl.stringAscii("unchecked"));
      expect(licData["license-type"]).toStrictEqual(Cl.stringAscii("GPL-3.0"));
    });
  });

  describe("check-dependency-compliance", () => {
    it("should check compatibility between two project releases", () => {
      const pid1 = setupProject("lic-compat-from", deployer);
      const pid2 = setupProject("lic-compat-to", deployer);

      simnet.callPublicFn(
        "license-metadata-compliance",
        "set-license",
        [Cl.uint(pid1), Cl.stringAscii("v1.0.0"), Cl.stringAscii("MIT"), Cl.stringAscii("")],
        deployer
      );

      simnet.callPublicFn(
        "license-metadata-compliance",
        "set-license",
        [Cl.uint(pid2), Cl.stringAscii("v1.0.0"), Cl.stringAscii("Apache-2.0"), Cl.stringAscii("")],
        deployer
      );

      // Set compatibility rule
      simnet.callPublicFn(
        "license-metadata-compliance",
        "set-compatibility-rule",
        [Cl.stringAscii("MIT"), Cl.stringAscii("Apache-2.0"), Cl.bool(true)],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        "license-metadata-compliance",
        "check-dependency-compliance",
        [
          Cl.uint(pid1),
          Cl.stringAscii("v1.0.0"),
          Cl.uint(pid2),
          Cl.stringAscii("v1.0.0"),
        ],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should detect incompatible licenses", () => {
      const pid1 = setupProject("lic-incompat-from", deployer);
      const pid2 = setupProject("lic-incompat-to", deployer);

      simnet.callPublicFn(
        "license-metadata-compliance",
        "set-license",
        [Cl.uint(pid1), Cl.stringAscii("v1.0.0"), Cl.stringAscii("GPL-3.0"), Cl.stringAscii("")],
        deployer
      );

      simnet.callPublicFn(
        "license-metadata-compliance",
        "set-license",
        [Cl.uint(pid2), Cl.stringAscii("v1.0.0"), Cl.stringAscii("MIT"), Cl.stringAscii("")],
        deployer
      );

      // Set incompatibility rule
      simnet.callPublicFn(
        "license-metadata-compliance",
        "set-compatibility-rule",
        [Cl.stringAscii("GPL-3.0"), Cl.stringAscii("MIT"), Cl.bool(false)],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        "license-metadata-compliance",
        "check-dependency-compliance",
        [
          Cl.uint(pid1),
          Cl.stringAscii("v1.0.0"),
          Cl.uint(pid2),
          Cl.stringAscii("v1.0.0"),
        ],
        deployer
      );
      expect(result).toBeOk(Cl.bool(false));
    });
  });

  describe("read-only functions", () => {
    it("should get license info for project release", () => {
      const pid = setupProject("lic-info-proj", deployer);

      simnet.callPublicFn(
        "license-metadata-compliance",
        "set-license",
        [
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("No additional terms"),
        ],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        "license-metadata-compliance",
        "get-license",
        [Cl.uint(pid), Cl.stringAscii("v1.0.0")],
        deployer
      );

      const licData = (result as any).value.data;
      expect(licData["license-type"]).toStrictEqual(Cl.stringAscii("MIT"));
      expect(licData["additional-terms"]).toStrictEqual(Cl.stringAscii("No additional terms"));
      expect(licData["compliance-status"]).toStrictEqual(Cl.stringAscii("unchecked"));
    });

    it("should return none for non-existent license", () => {
      const { result } = simnet.callReadOnlyFn(
        "license-metadata-compliance",
        "get-license",
        [Cl.uint(999), Cl.stringAscii("v1.0.0")],
        deployer
      );
      expect(result).toBeNone();
    });

    it("should get known license info", () => {
      simnet.callPublicFn(
        "license-metadata-compliance",
        "register-known-license",
        [Cl.stringAscii("GPL-3.0"), Cl.bool(true), Cl.bool(false)],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        "license-metadata-compliance",
        "get-known-license",
        [Cl.stringAscii("GPL-3.0")],
        deployer
      );
      expect(result).toBeSome(
        Cl.tuple({
          "is-copyleft": Cl.bool(true),
          "is-permissive": Cl.bool(false),
        })
      );
    });
  });
});
