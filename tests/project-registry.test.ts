import { describe, expect, it, beforeEach } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;
const wallet2 = accounts.get("wallet_2")!;

describe("Project Registry Contract", () => {
  describe("register-project", () => {
    it("should register a new project successfully", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("my-awesome-lib"),
          Cl.stringAscii("A useful open source library"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/user/my-awesome-lib"),
        ],
        deployer
      );
      expect(result).toBeOk(Cl.uint(1));
    });

    it("should auto-increment project IDs", () => {
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("project-one"),
          Cl.stringAscii("First project"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/user/one"),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("project-two"),
          Cl.stringAscii("Second project"),
          Cl.stringAscii("Apache-2.0"),
          Cl.stringAscii("https://github.com/user/two"),
        ],
        deployer
      );
      expect(result).toBeOk(Cl.uint(2));
    });

    it("should reject duplicate project names", () => {
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("unique-project"),
          Cl.stringAscii("Description"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/user/unique"),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("unique-project"),
          Cl.stringAscii("Another description"),
          Cl.stringAscii("GPL-3.0"),
          Cl.stringAscii("https://github.com/other/unique"),
        ],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(101)); // ERR-PROJECT-EXISTS
    });

    it("should reject empty project names", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii(""),
          Cl.stringAscii("Description"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/user/empty"),
        ],
        deployer
      );
      expect(result).toBeErr(Cl.uint(103)); // ERR-INVALID-NAME
    });

    it("should reject empty license", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("no-license-project"),
          Cl.stringAscii("Description"),
          Cl.stringAscii(""),
          Cl.stringAscii("https://github.com/user/nolicense"),
        ],
        deployer
      );
      expect(result).toBeErr(Cl.uint(104)); // ERR-INVALID-LICENSE
    });

    it("should allow different users to register projects", () => {
      const { result: r1 } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("deployer-project"),
          Cl.stringAscii("Deployer's project"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/deployer/proj"),
        ],
        deployer
      );
      expect(r1).toBeOk(Cl.uint(1));

      const { result: r2 } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("wallet1-project"),
          Cl.stringAscii("Wallet1's project"),
          Cl.stringAscii("Apache-2.0"),
          Cl.stringAscii("https://github.com/wallet1/proj"),
        ],
        wallet1
      );
      expect(r2).toBeOk(Cl.uint(2));
    });
  });

  describe("get-project", () => {
    it("should return project data for existing project", () => {
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("test-project"),
          Cl.stringAscii("A test project"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/test/proj"),
        ],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-project",
        [Cl.uint(1)],
        deployer
      );
      expect(result).toBeSome(
        Cl.tuple({
          name: Cl.stringAscii("test-project"),
          description: Cl.stringAscii("A test project"),
          owner: Cl.standardPrincipal(deployer),
          "primary-license": Cl.stringAscii("MIT"),
          "repo-url": Cl.stringAscii("https://github.com/test/proj"),
          "created-at": Cl.uint(0),
          "is-active": Cl.bool(true),
        })
      );
    });

    it("should return none for non-existent project", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-project",
        [Cl.uint(999)],
        deployer
      );
      expect(result).toBeNone();
    });
  });

  describe("get-project-id-by-name", () => {
    it("should return project ID for registered name", () => {
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("named-project"),
          Cl.stringAscii("Description"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/user/named"),
        ],
        deployer
      );

      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-project-id-by-name",
        [Cl.stringAscii("named-project")],
        deployer
      );
      expect(result).toBeSome(
        Cl.tuple({ "project-id": Cl.uint(1) })
      );
    });

    it("should return none for unregistered name", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-project-id-by-name",
        [Cl.stringAscii("nonexistent")],
        deployer
      );
      expect(result).toBeNone();
    });
  });

  describe("update-project", () => {
    it("should allow owner to update project metadata", () => {
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("updatable-project"),
          Cl.stringAscii("Original description"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/user/original"),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "project-registry",
        "update-project",
        [
          Cl.uint(1),
          Cl.stringAscii("Updated description"),
          Cl.stringAscii("https://github.com/user/updated"),
        ],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should reject non-owner updates", () => {
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("owned-project"),
          Cl.stringAscii("Description"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/user/owned"),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "project-registry",
        "update-project",
        [
          Cl.uint(1),
          Cl.stringAscii("Hacked description"),
          Cl.stringAscii("https://evil.com/hacked"),
        ],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(100)); // ERR-NOT-AUTHORIZED
    });

    it("should reject update for non-existent project", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "update-project",
        [
          Cl.uint(999),
          Cl.stringAscii("Description"),
          Cl.stringAscii("https://example.com"),
        ],
        deployer
      );
      expect(result).toBeErr(Cl.uint(102)); // ERR-PROJECT-NOT-FOUND
    });
  });

  describe("update-primary-license", () => {
    it("should allow owner to update the license", () => {
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("license-project"),
          Cl.stringAscii("Description"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/user/lic"),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "project-registry",
        "update-primary-license",
        [Cl.uint(1), Cl.stringAscii("Apache-2.0")],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should reject empty license update", () => {
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("license-project2"),
          Cl.stringAscii("Description"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/user/lic2"),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "project-registry",
        "update-primary-license",
        [Cl.uint(1), Cl.stringAscii("")],
        deployer
      );
      expect(result).toBeErr(Cl.uint(104)); // ERR-INVALID-LICENSE
    });

    it("should reject non-owner license update", () => {
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("license-project3"),
          Cl.stringAscii("Description"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/user/lic3"),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "project-registry",
        "update-primary-license",
        [Cl.uint(1), Cl.stringAscii("GPL-3.0")],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(100)); // ERR-NOT-AUTHORIZED
    });
  });

  describe("transfer-ownership", () => {
    it("should transfer ownership to a new principal", () => {
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("transferable-project"),
          Cl.stringAscii("Description"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/user/transfer"),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "project-registry",
        "transfer-ownership",
        [Cl.uint(1), Cl.standardPrincipal(wallet1)],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));

      // Verify new owner
      const { result: ownerResult } = simnet.callReadOnlyFn(
        "project-registry",
        "is-project-owner",
        [Cl.uint(1), Cl.standardPrincipal(wallet1)],
        deployer
      );
      expect(ownerResult).toBeBool(true);
    });

    it("should reject transfer by non-owner", () => {
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("no-transfer-project"),
          Cl.stringAscii("Description"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/user/notransfer"),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "project-registry",
        "transfer-ownership",
        [Cl.uint(1), Cl.standardPrincipal(wallet2)],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(100)); // ERR-NOT-AUTHORIZED
    });
  });

  describe("deactivate-project", () => {
    it("should deactivate a project", () => {
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("deactivatable-project"),
          Cl.stringAscii("Description"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/user/deact"),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "project-registry",
        "deactivate-project",
        [Cl.uint(1)],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should reject deactivation by non-owner", () => {
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("nodeact-project"),
          Cl.stringAscii("Description"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/user/nodeact"),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "project-registry",
        "deactivate-project",
        [Cl.uint(1)],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(100)); // ERR-NOT-AUTHORIZED
    });
  });

  describe("read-only helpers", () => {
    it("should report project-exists correctly", () => {
      const { result: before } = simnet.callReadOnlyFn(
        "project-registry",
        "project-exists",
        [Cl.uint(1)],
        deployer
      );
      expect(before).toBeBool(false);

      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("exists-project"),
          Cl.stringAscii("Description"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/user/exists"),
        ],
        deployer
      );

      const { result: after } = simnet.callReadOnlyFn(
        "project-registry",
        "project-exists",
        [Cl.uint(1)],
        deployer
      );
      expect(after).toBeBool(true);
    });

    it("should return correct next-project-id", () => {
      const { result: initial } = simnet.callReadOnlyFn(
        "project-registry",
        "get-next-project-id",
        [],
        deployer
      );
      expect(initial).toBeUint(1);

      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("id-project"),
          Cl.stringAscii("Description"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/user/id"),
        ],
        deployer
      );

      const { result: afterOne } = simnet.callReadOnlyFn(
        "project-registry",
        "get-next-project-id",
        [],
        deployer
      );
      expect(afterOne).toBeUint(2);
    });
  });
});
