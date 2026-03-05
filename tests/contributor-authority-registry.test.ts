import { describe, expect, it } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const wallet1 = accounts.get("wallet_1")!;
const wallet2 = accounts.get("wallet_2")!;
const wallet3 = accounts.get("wallet_3")!;

// Helper: register a project and initialize owner in contributor registry
function setupProject(name: string, caller: string) {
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

  const init = simnet.callPublicFn(
    "contributor-authority-registry",
    "initialize-project-owner",
    [reg.result.value as any],
    caller
  );

  return { projectId: reg.result, initResult: init.result };
}

describe("Contributor & Authority Registry Contract", () => {
  describe("initialize-project-owner", () => {
    it("should initialize the project owner in the contributor registry", () => {
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("init-owner-project"),
          Cl.stringAscii("Description"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/user/init"),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "initialize-project-owner",
        [Cl.uint(1)],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should reject non-owner initialization", () => {
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("non-owner-init"),
          Cl.stringAscii("Description"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/user/nonowner"),
        ],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "initialize-project-owner",
        [Cl.uint(1)],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(200)); // ERR-NOT-AUTHORIZED
    });

    it("should reject initialization for non-existent project", () => {
      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "initialize-project-owner",
        [Cl.uint(999)],
        deployer
      );
      expect(result).toBeErr(Cl.uint(201)); // ERR-PROJECT-NOT-FOUND
    });

    it("should reject duplicate owner initialization", () => {
      simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("dup-init-project"),
          Cl.stringAscii("Description"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/user/dup"),
        ],
        deployer
      );

      simnet.callPublicFn(
        "contributor-authority-registry",
        "initialize-project-owner",
        [Cl.uint(1)],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "initialize-project-owner",
        [Cl.uint(1)],
        deployer
      );
      expect(result).toBeErr(Cl.uint(202)); // ERR-CONTRIBUTOR-EXISTS
    });
  });

  describe("add-contributor", () => {
    it("should allow owner to add a contributor", () => {
      setupProject("add-contrib-proj", deployer);

      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet1), Cl.stringAscii("contributor")],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should allow owner to add a maintainer", () => {
      setupProject("add-maint-proj", deployer);

      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet1), Cl.stringAscii("maintainer")],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should reject duplicate contributor", () => {
      setupProject("dup-contrib-proj", deployer);

      simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet1), Cl.stringAscii("contributor")],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet1), Cl.stringAscii("maintainer")],
        deployer
      );
      expect(result).toBeErr(Cl.uint(202)); // ERR-CONTRIBUTOR-EXISTS
    });

    it("should reject invalid role", () => {
      setupProject("invalid-role-proj", deployer);

      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet1), Cl.stringAscii("admin")],
        deployer
      );
      expect(result).toBeErr(Cl.uint(204)); // ERR-INVALID-ROLE
    });

    it("should reject contributor adding owner role", () => {
      setupProject("no-owner-add-proj", deployer);

      // Add wallet1 as maintainer
      simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet1), Cl.stringAscii("maintainer")],
        deployer
      );

      // Maintainer cannot add someone as owner
      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet2), Cl.stringAscii("owner")],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(200)); // ERR-NOT-AUTHORIZED
    });

    it("should allow maintainer to add a contributor", () => {
      setupProject("maint-adds-proj", deployer);

      // Add wallet1 as maintainer
      simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet1), Cl.stringAscii("maintainer")],
        deployer
      );

      // Maintainer adds contributor
      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet2), Cl.stringAscii("contributor")],
        wallet1
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should reject unauthorized user adding contributor", () => {
      setupProject("unauth-add-proj", deployer);

      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet2), Cl.stringAscii("contributor")],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(200)); // ERR-NOT-AUTHORIZED
    });
  });

  describe("update-contributor-role", () => {
    it("should allow owner to change contributor role", () => {
      setupProject("update-role-proj", deployer);

      simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet1), Cl.stringAscii("contributor")],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "update-contributor-role",
        [Cl.uint(1), Cl.standardPrincipal(wallet1), Cl.stringAscii("maintainer")],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("should prevent changing owner role via update", () => {
      setupProject("no-change-owner-proj", deployer);

      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "update-contributor-role",
        [Cl.uint(1), Cl.standardPrincipal(deployer), Cl.stringAscii("contributor")],
        deployer
      );
      expect(result).toBeErr(Cl.uint(205)); // ERR-CANNOT-REMOVE-OWNER
    });

    it("should reject role change by non-owner", () => {
      setupProject("non-owner-role-proj", deployer);

      simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet1), Cl.stringAscii("maintainer")],
        deployer
      );

      simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet2), Cl.stringAscii("contributor")],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "update-contributor-role",
        [Cl.uint(1), Cl.standardPrincipal(wallet2), Cl.stringAscii("maintainer")],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(200)); // ERR-NOT-AUTHORIZED
    });
  });

  describe("revoke-contributor", () => {
    it("should allow owner to revoke a contributor", () => {
      setupProject("revoke-proj", deployer);

      simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet1), Cl.stringAscii("contributor")],
        deployer
      );

      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "revoke-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet1)],
        deployer
      );
      expect(result).toBeOk(Cl.bool(true));

      // Verify the contributor is no longer active
      const { result: active } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "is-active-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet1)],
        deployer
      );
      expect(active).toBeBool(false);
    });

    it("should prevent revoking the owner", () => {
      setupProject("no-revoke-owner-proj", deployer);

      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "revoke-contributor",
        [Cl.uint(1), Cl.standardPrincipal(deployer)],
        deployer
      );
      expect(result).toBeErr(Cl.uint(205)); // ERR-CANNOT-REMOVE-OWNER
    });

    it("should reject revocation by non-owner", () => {
      setupProject("no-revoke-by-maint", deployer);

      simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet1), Cl.stringAscii("maintainer")],
        deployer
      );

      simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet2), Cl.stringAscii("contributor")],
        deployer
      );

      // Maintainer tries to revoke contributor
      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "revoke-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet2)],
        wallet1
      );
      expect(result).toBeErr(Cl.uint(200)); // ERR-NOT-AUTHORIZED
    });
  });

  describe("read-only helpers", () => {
    it("should return correct contributor count", () => {
      setupProject("count-proj", deployer);

      const { result: initial } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "get-contributor-count",
        [Cl.uint(1)],
        deployer
      );
      expect(initial).toBeTuple({ count: Cl.uint(1) });

      simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet1), Cl.stringAscii("contributor")],
        deployer
      );

      const { result: afterAdd } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "get-contributor-count",
        [Cl.uint(1)],
        deployer
      );
      expect(afterAdd).toBeTuple({ count: Cl.uint(2) });
    });

    it("should check can-manage-project correctly", () => {
      setupProject("manage-proj", deployer);

      const { result: ownerCan } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "can-manage-project",
        [Cl.uint(1), Cl.standardPrincipal(deployer)],
        deployer
      );
      expect(ownerCan).toBeBool(true);

      const { result: randomCannot } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "can-manage-project",
        [Cl.uint(1), Cl.standardPrincipal(wallet1)],
        deployer
      );
      expect(randomCannot).toBeBool(false);

      // Add maintainer
      simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet1), Cl.stringAscii("maintainer")],
        deployer
      );

      const { result: maintainerCan } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "can-manage-project",
        [Cl.uint(1), Cl.standardPrincipal(wallet1)],
        deployer
      );
      expect(maintainerCan).toBeBool(true);
    });

    it("should check is-owner correctly", () => {
      setupProject("owner-check-proj", deployer);

      const { result: isOwner } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "is-owner",
        [Cl.uint(1), Cl.standardPrincipal(deployer)],
        deployer
      );
      expect(isOwner).toBeBool(true);

      const { result: isNotOwner } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "is-owner",
        [Cl.uint(1), Cl.standardPrincipal(wallet1)],
        deployer
      );
      expect(isNotOwner).toBeBool(false);
    });

    it("should get contributor role", () => {
      setupProject("get-role-proj", deployer);

      simnet.callPublicFn(
        "contributor-authority-registry",
        "add-contributor",
        [Cl.uint(1), Cl.standardPrincipal(wallet1), Cl.stringAscii("maintainer")],
        deployer
      );

      const { result: role } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "get-role",
        [Cl.uint(1), Cl.standardPrincipal(wallet1)],
        deployer
      );
      expect(role).toBeSome(Cl.stringAscii("maintainer"));

      const { result: noRole } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "get-role",
        [Cl.uint(1), Cl.standardPrincipal(wallet2)],
        deployer
      );
      expect(noRole).toBeNone();
    });
  });
});
