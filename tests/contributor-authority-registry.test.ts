import { describe, expect, it, beforeEach } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const owner = accounts.get("wallet_1")!;
const maintainer = accounts.get("wallet_2")!;
const contributor = accounts.get("wallet_3")!;
const unauthorized = accounts.get("wallet_4")!;

// Helper function to register a project
function registerProject(sender: string, name: string) {
  return simnet.callPublicFn(
    "project-registry",
    "register-project",
    [
      Cl.stringAscii(name),
      Cl.stringAscii("Test project"),
      Cl.stringAscii("MIT"),
      Cl.stringAscii("https://github.com/test"),
    ],
    sender
  );
}

// Helper function to add a contributor
function addContributor(projectId: number, contributorAddr: string, role: string, sender: string) {
  return simnet.callPublicFn(
    "contributor-authority-registry",
    "add-contributor",
    [Cl.uint(projectId), Cl.principal(contributorAddr), Cl.stringAscii(role)],
    sender
  );
}

describe("contributor-authority-registry contract", () => {
  describe("add-contributor", () => {
    beforeEach(() => {
      registerProject(owner, "TestProject");
    });

    it("successfully adds a contributor by project owner", () => {
      const { result } = addContributor(1, maintainer, "maintainer", owner);
      expect(result).toBeOk(Cl.bool(true));
    });

    it("stores contributor data correctly", () => {
      addContributor(1, maintainer, "maintainer", owner);
      const { result } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "get-contributor",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );
      
      expect(result.type).toBe("some");
    });

    it("increments contributor count", () => {
      addContributor(1, maintainer, "maintainer", owner);
      const { result } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "get-contributor-count",
        [Cl.uint(1)],
        owner
      );
      expect(result).toBeUint(1);
    });

    it("increments role count", () => {
      addContributor(1, maintainer, "maintainer", owner);
      const { result } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "get-role-count",
        [Cl.uint(1), Cl.stringAscii("maintainer")],
        owner
      );
      expect(result).toBeUint(1);
    });

    it("fails when non-owner tries to add contributor", () => {
      const { result } = addContributor(1, maintainer, "maintainer", unauthorized);
      expect(result).toBeErr(Cl.uint(200)); // ERR-UNAUTHORIZED
    });

    it("fails with invalid role", () => {
      const { result } = addContributor(1, maintainer, "invalid-role", owner);
      expect(result).toBeErr(Cl.uint(204)); // ERR-INVALID-ROLE
    });

    it("fails when contributor already exists", () => {
      addContributor(1, maintainer, "maintainer", owner);
      const { result } = addContributor(1, maintainer, "contributor", owner);
      expect(result).toBeErr(Cl.uint(203)); // ERR-CONTRIBUTOR-ALREADY-EXISTS
    });

    it("fails for non-existent project", () => {
      const { result } = addContributor(999, maintainer, "maintainer", owner);
      expect(result).toBeErr(Cl.uint(201)); // ERR-PROJECT-NOT-FOUND
    });
  });

  describe("update-contributor-role", () => {
    beforeEach(() => {
      registerProject(owner, "TestProject");
      addContributor(1, maintainer, "contributor", owner);
    });

    it("successfully updates contributor role", () => {
      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "update-contributor-role",
        [Cl.uint(1), Cl.principal(maintainer), Cl.stringAscii("maintainer")],
        owner
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("updates role counts correctly", () => {
      simnet.callPublicFn(
        "contributor-authority-registry",
        "update-contributor-role",
        [Cl.uint(1), Cl.principal(maintainer), Cl.stringAscii("maintainer")],
        owner
      );

      const contributorCount = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "get-role-count",
        [Cl.uint(1), Cl.stringAscii("contributor")],
        owner
      );
      expect(contributorCount.result).toBeUint(0);

      const maintainerCount = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "get-role-count",
        [Cl.uint(1), Cl.stringAscii("maintainer")],
        owner
      );
      expect(maintainerCount.result).toBeUint(1);
    });

    it("fails when non-owner tries to update", () => {
      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "update-contributor-role",
        [Cl.uint(1), Cl.principal(maintainer), Cl.stringAscii("maintainer")],
        unauthorized
      );
      expect(result).toBeErr(Cl.uint(200)); // ERR-UNAUTHORIZED
    });

    it("fails for non-existent contributor", () => {
      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "update-contributor-role",
        [Cl.uint(1), Cl.principal(contributor), Cl.stringAscii("maintainer")],
        owner
      );
      expect(result).toBeErr(Cl.uint(202)); // ERR-CONTRIBUTOR-NOT-FOUND
    });
  });

  describe("revoke-contributor", () => {
    beforeEach(() => {
      registerProject(owner, "TestProject");
      addContributor(1, maintainer, "maintainer", owner);
    });

    it("successfully revokes contributor", () => {
      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "revoke-contributor",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("updates contributor status to revoked", () => {
      simnet.callPublicFn(
        "contributor-authority-registry",
        "revoke-contributor",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );

      const { result } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "get-contributor-status",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );
      expect(result).toBeSome(Cl.stringAscii("revoked"));
    });

    it("decrements contributor count", () => {
      simnet.callPublicFn(
        "contributor-authority-registry",
        "revoke-contributor",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );

      const { result } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "get-contributor-count",
        [Cl.uint(1)],
        owner
      );
      expect(result).toBeUint(0);
    });

    it("fails when non-owner tries to revoke", () => {
      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "revoke-contributor",
        [Cl.uint(1), Cl.principal(maintainer)],
        unauthorized
      );
      expect(result).toBeErr(Cl.uint(200)); // ERR-UNAUTHORIZED
    });

    it("fails when already revoked", () => {
      simnet.callPublicFn(
        "contributor-authority-registry",
        "revoke-contributor",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );

      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "revoke-contributor",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );
      expect(result).toBeErr(Cl.uint(205)); // ERR-INVALID-STATUS
    });
  });

  describe("reinstate-contributor", () => {
    beforeEach(() => {
      registerProject(owner, "TestProject");
      addContributor(1, maintainer, "maintainer", owner);
      simnet.callPublicFn(
        "contributor-authority-registry",
        "revoke-contributor",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );
    });

    it("successfully reinstates contributor", () => {
      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "reinstate-contributor",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("updates status to active", () => {
      simnet.callPublicFn(
        "contributor-authority-registry",
        "reinstate-contributor",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );

      const { result } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "is-active-contributor",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );
      expect(result).toBeBool(true);
    });

    it("increments contributor count", () => {
      simnet.callPublicFn(
        "contributor-authority-registry",
        "reinstate-contributor",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );

      const { result } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "get-contributor-count",
        [Cl.uint(1)],
        owner
      );
      expect(result).toBeUint(1);
    });
  });

  describe("remove-contributor", () => {
    beforeEach(() => {
      registerProject(owner, "TestProject");
      addContributor(1, maintainer, "maintainer", owner);
    });

    it("successfully removes contributor", () => {
      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "remove-contributor",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("contributor no longer exists after removal", () => {
      simnet.callPublicFn(
        "contributor-authority-registry",
        "remove-contributor",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );

      const { result } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "get-contributor",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );
      expect(result).toBeNone();
    });

    it("fails when trying to remove self", () => {
      // First, owner adds themselves as a contributor (maintainer role)
      addContributor(1, owner, "maintainer", owner);
      
      const { result } = simnet.callPublicFn(
        "contributor-authority-registry",
        "remove-contributor",
        [Cl.uint(1), Cl.principal(owner)],
        owner
      );
      expect(result).toBeErr(Cl.uint(206)); // ERR-CANNOT-REMOVE-SELF
    });
  });

  describe("read-only functions", () => {
    beforeEach(() => {
      registerProject(owner, "TestProject");
      addContributor(1, maintainer, "maintainer", owner);
      addContributor(1, contributor, "contributor", owner);
    });

    it("has-role returns true for correct role", () => {
      const { result } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "has-role",
        [Cl.uint(1), Cl.principal(maintainer), Cl.stringAscii("maintainer")],
        owner
      );
      expect(result).toBeBool(true);
    });

    it("has-role returns false for incorrect role", () => {
      const { result } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "has-role",
        [Cl.uint(1), Cl.principal(maintainer), Cl.stringAscii("owner")],
        owner
      );
      expect(result).toBeBool(false);
    });

    it("can-modify-project returns true for maintainer", () => {
      const { result } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "can-modify-project",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );
      expect(result).toBeBool(true);
    });

    it("can-modify-project returns false for contributor", () => {
      const { result } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "can-modify-project",
        [Cl.uint(1), Cl.principal(contributor)],
        owner
      );
      expect(result).toBeBool(false);
    });

    it("get-contributor-count returns correct count", () => {
      const { result } = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "get-contributor-count",
        [Cl.uint(1)],
        owner
      );
      expect(result).toBeUint(2);
    });
  });

  describe("integration scenarios", () => {
    it("handles complete lifecycle", () => {
      registerProject(owner, "Lifecycle");
      
      // Add contributor
      addContributor(1, maintainer, "contributor", owner);
      
      // Update role
      simnet.callPublicFn(
        "contributor-authority-registry",
        "update-contributor-role",
        [Cl.uint(1), Cl.principal(maintainer), Cl.stringAscii("maintainer")],
        owner
      );
      
      // Verify role
      const roleResult = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "get-contributor-role",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );
      expect(roleResult.result).toBeSome(Cl.stringAscii("maintainer"));
      
      // Revoke
      simnet.callPublicFn(
        "contributor-authority-registry",
        "revoke-contributor",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );
      
      // Verify inactive
      const activeResult = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "is-active-contributor",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );
      expect(activeResult.result).toBeBool(false);
      
      // Reinstate
      simnet.callPublicFn(
        "contributor-authority-registry",
        "reinstate-contributor",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );
      
      // Verify active again
      const reinstatedResult = simnet.callReadOnlyFn(
        "contributor-authority-registry",
        "is-active-contributor",
        [Cl.uint(1), Cl.principal(maintainer)],
        owner
      );
      expect(reinstatedResult.result).toBeBool(true);
    });
  });
});
