import { describe, expect, it } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;
const wallet2 = accounts.get("wallet_2")!;

// Helper: register a project and set up owner in contributor registry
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

describe("Dependency Tracker Contract", () => {
  describe("add-dependency", () => {
    it("should add a dependency between two projects", () => {
      const pid1 = setupProject("dep-from-proj", deployer);
      const pid2 = setupProject("dep-to-proj", deployer);

      const { result } = simnet.callPublicFn(
        "dependency-tracker",
        "add-dependency",
        [
          Cl.uint(pid1),
          Cl.uint(pid2),
          Cl.stringAscii("v1.0.0"),
          Cl.stringAscii("direct"),
        ],
        deployer
      );
      expect(result).toBeOk(Cl.uint(1));
    });

    it("should reject self-dependency", () => {
      const pid = setupProject("self-dep-proj", deployer);

      const { result } = simnet.callPublicFn(
        "dependency-tracker",
        "add-dependency",
        [
          Cl.uint(pid),
          Cl.uint(pid),
          Cl.stringAscii("v1.0.0"),
          Cl.stringAscii("direct"),
        ],
        deployer
      );
      expect(result).toBeErr(Cl.uint(304)); // ERR-SELF-DEPENDENCY
    });

    it("should reject dependency on non-existent project", () => {
      const pid = setupProject("dep-noexist-proj", deployer);

      const { result } = simnet.callPublicFn(
        "dependency-tracker",
        "add-dependency",
        [
          Cl.uint(pid),
          Cl.uint(999),
          Cl.stringAscii("v1.0.0"),
          Cl.stringAscii("direct"),
        ],
        deployer
      );
      expect(result).toBeErr(Cl.uint(301)); // ERR-PROJECT-NOT-FOUND
    });

    it("should reject unauthorized dependency addition", () => {
      const pid1 = setupProject("dep-unauth-from", deployer);
      const pid2 = setupProject("dep-unauth-to", deployer);

      const { result } = simnet.callPublicFn(
        "dependency-tracker",
        "add-dependency",
        [
          Cl.uint(pid1),
          Cl.uint(pid2),
          Cl.stringAscii("v1.0.0"),
          Cl.stringAscii("direct"),
        ],
        wallet1 // Not owner or maintainer
      );
      expect(result).toBeErr(Cl.uint(300)); // ERR-NOT-AUTHORIZED
    });

    it("should reject invalid relation type", () => {
      const pid1 = setupProject("dep-inv-from", deployer);
      const pid2 = setupProject("dep-inv-to", deployer);

      const { result } = simnet.callPublicFn(
        "dependency-tracker",
        "add-dependency",
        [
          Cl.uint(pid1),
          Cl.uint(pid2),
          Cl.stringAscii("v1.0.0"),
          Cl.stringAscii("invalid"),
        ],
        deployer
      );
      expect(result).toBeErr(Cl.uint(305)); // ERR-INVALID-RELATION-TYPE
    });

    it("should reject duplicate dependency", () => {
      const pid1 = setupProject("dep-dup-from", deployer);
      const pid2 = setupProject("dep-dup-to", deployer);

      simnet.callPublicFn(
        "dependency-tracker",
        "add-dependency",
        [
          Cl.uint(pid1),
          Cl.uint(pid2),
          Cl.stringAscii("v1.0.0"),
          Cl.stringAscii("direct"),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "dependency-tracker",
        "add-dependency",
        [
          Cl.uint(pid1),
          Cl.uint(pid2),
          Cl.stringAscii("v2.0.0"),
          Cl.stringAscii("direct"),
        ],
        deployer
      );
      expect(result).toBeErr(Cl.uint(302)); // ERR-DEPENDENCY-EXISTS
    });

    it("should support all valid relation types", () => {
      const pid1 = setupProject("dep-types-from", deployer);
      const pid2 = setupProject("dep-types-to1", deployer);
      const pid3 = setupProject("dep-types-to2", deployer);
      const pid4 = setupProject("dep-types-to3", deployer);
      const pid5 = setupProject("dep-types-to4", deployer);

      const types = ["direct", "transitive", "dev", "optional"];
      const targets = [pid2, pid3, pid4, pid5];

      for (let i = 0; i < types.length; i++) {
        const { result } = simnet.callPublicFn(
          "dependency-tracker",
          "add-dependency",
          [
            Cl.uint(pid1),
            Cl.uint(targets[i]),
            Cl.stringAscii("v1.0.0"),
            Cl.stringAscii(types[i]),
          ],
          deployer
        );
        expect(result).toBeOk(Cl.uint(i + 1));
      }
    });

    it("should allow maintainer to add dependencies", () => {
      const pid1 = setupProject("dep-maint-from", deployer);
      const pid2 = setupProject("dep-maint-to", deployer);

      // Add wallet1 as maintainer
      simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(pid1), Cl.standardPrincipal(wallet1), Cl.stringAscii("maintainer")],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "dependency-tracker",
        "add-dependency",
        [
          Cl.uint(pid1),
          Cl.uint(pid2),
          Cl.stringAscii("v1.0.0"),
          Cl.stringAscii("direct"),
        ],
        wallet1
      );
      expect(result).toBeOk(Cl.uint(1));
    });
  });

  describe("update-dependency-release", () => {
    it("should update the release tag of a dependency", () => {
      const pid1 = setupProject("upd-dep-from", deployer);
      const pid2 = setupProject("upd-dep-to", deployer);

      simnet.callPublicFn(
        "dependency-tracker",
        "add-dependency",
        [
          Cl.uint(pid1),
          Cl.uint(pid2),
          Cl.stringAscii("v1.0.0"),
          Cl.stringAscii("direct"),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "dependency-tracker",
        "update-dependency-release",
        [Cl.uint(pid1), Cl.uint(pid2), Cl.stringAscii("v2.0.0")],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should reject update for non-existent dependency", () => {
      const { result } = simnet.callPublicFn(
        "dependency-tracker",
        "update-dependency-release",
        [Cl.uint(999), Cl.uint(998), Cl.stringAscii("v2.0.0")],
        deployer
      );
      expect(result).toBeErr(Cl.uint(303)); // ERR-DEPENDENCY-NOT-FOUND
    });

    it("should reject update by unauthorized user", () => {
      const pid1 = setupProject("upd-dep-unauth-from", deployer);
      const pid2 = setupProject("upd-dep-unauth-to", deployer);

      simnet.callPublicFn(
        "dependency-tracker",
        "add-dependency",
        [
          Cl.uint(pid1),
          Cl.uint(pid2),
          Cl.stringAscii("v1.0.0"),
          Cl.stringAscii("direct"),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "dependency-tracker",
        "update-dependency-release",
        [Cl.uint(pid1), Cl.uint(pid2), Cl.stringAscii("v2.0.0")],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(300)); // ERR-NOT-AUTHORIZED
    });
  });

  describe("remove-dependency", () => {
    it("should deactivate a dependency", () => {
      const pid1 = setupProject("rm-dep-from", deployer);
      const pid2 = setupProject("rm-dep-to", deployer);

      simnet.callPublicFn(
        "dependency-tracker",
        "add-dependency",
        [
          Cl.uint(pid1),
          Cl.uint(pid2),
          Cl.stringAscii("v1.0.0"),
          Cl.stringAscii("direct"),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "dependency-tracker",
        "remove-dependency",
        [Cl.uint(pid1), Cl.uint(pid2)],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));

      // Verify dependency is inactive
      const { result: exists } = simnet.callReadOnlyFn(
        "dependency-tracker",
        "dependency-exists",
        [Cl.uint(pid1), Cl.uint(pid2)],
        deployer
      );
      expect(exists).toBeBool(false);
    });

    it("should reject removing already inactive dependency", () => {
      const pid1 = setupProject("rm-dep-inact-from", deployer);
      const pid2 = setupProject("rm-dep-inact-to", deployer);

      simnet.callPublicFn(
        "dependency-tracker",
        "add-dependency",
        [
          Cl.uint(pid1),
          Cl.uint(pid2),
          Cl.stringAscii("v1.0.0"),
          Cl.stringAscii("direct"),
        ],
        deployer
      );

      simnet.callPublicFn(
        "dependency-tracker",
        "remove-dependency",
        [Cl.uint(pid1), Cl.uint(pid2)],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "dependency-tracker",
        "remove-dependency",
        [Cl.uint(pid1), Cl.uint(pid2)],
        deployer
      );
      expect(result).toBeErr(Cl.uint(306)); // ERR-DEPENDENCY-INACTIVE
    });

    it("should reject unauthorized removal", () => {
      const pid1 = setupProject("rm-dep-unauth-from", deployer);
      const pid2 = setupProject("rm-dep-unauth-to", deployer);

      simnet.callPublicFn(
        "dependency-tracker",
        "add-dependency",
        [
          Cl.uint(pid1),
          Cl.uint(pid2),
          Cl.stringAscii("v1.0.0"),
          Cl.stringAscii("direct"),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "dependency-tracker",
        "remove-dependency",
        [Cl.uint(pid1), Cl.uint(pid2)],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(300)); // ERR-NOT-AUTHORIZED
    });
  });

  describe("read-only functions", () => {
    it("should get dependency info", () => {
      const pid1 = setupProject("get-dep-from", deployer);
      const pid2 = setupProject("get-dep-to", deployer);

      simnet.callPublicFn(
        "dependency-tracker",
        "add-dependency",
        [
          Cl.uint(pid1),
          Cl.uint(pid2),
          Cl.stringAscii("v1.0.0"),
          Cl.stringAscii("direct"),
        ],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        "dependency-tracker",
        "get-dependency",
        [Cl.uint(pid1), Cl.uint(pid2)],
        deployer
      );
      expect(result).toBeSome(
        Cl.tuple({
          "dependency-id": Cl.uint(1),
          "added-by": Cl.standardPrincipal(deployer),
          "added-at": Cl.uint(0),
          "release-tag": Cl.stringAscii("v1.0.0"),
          "relation-type": Cl.stringAscii("direct"),
          "is-active": Cl.bool(true),
        })
      );
    });

    it("should return none for non-existent dependency", () => {
      const { result } = simnet.callReadOnlyFn(
        "dependency-tracker",
        "get-dependency",
        [Cl.uint(999), Cl.uint(998)],
        deployer
      );
      expect(result).toBeNone();
    });

    it("should track dependency counts", () => {
      const pid1 = setupProject("count-dep-from", deployer);
      const pid2 = setupProject("count-dep-to1", deployer);
      const pid3 = setupProject("count-dep-to2", deployer);

      simnet.callPublicFn(
        "dependency-tracker",
        "add-dependency",
        [Cl.uint(pid1), Cl.uint(pid2), Cl.stringAscii("v1.0.0"), Cl.stringAscii("direct")],
        deployer
      );

      simnet.callPublicFn(
        "dependency-tracker",
        "add-dependency",
        [Cl.uint(pid1), Cl.uint(pid3), Cl.stringAscii("v1.0.0"), Cl.stringAscii("direct")],
        deployer
      );

      const { result: depCount } = simnet.callReadOnlyFn(
        "dependency-tracker",
        "get-dependency-count",
        [Cl.uint(pid1)],
        deployer
      );
      expect(depCount).toBeTuple({ count: Cl.uint(2) });

      const { result: dependentCount } = simnet.callReadOnlyFn(
        "dependency-tracker",
        "get-dependent-count",
        [Cl.uint(pid2)],
        deployer
      );
      expect(dependentCount).toBeTuple({ count: Cl.uint(1) });
    });
  });
});
