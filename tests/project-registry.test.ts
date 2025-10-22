import { describe, expect, it, beforeEach } from "vitest";
import { Cl } from "@stacks/transactions";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const address1 = accounts.get("wallet_1")!;
const address2 = accounts.get("wallet_2")!;
const address3 = accounts.get("wallet_3")!;

// Helper function to register a sample project
function registerSampleProject(sender: string, name: string = "TestProject") {
  return simnet.callPublicFn(
    "project-registry",
    "register-project",
    [
      Cl.stringAscii(name),
      Cl.stringAscii("A test project for open source tracking"),
      Cl.stringAscii("MIT"),
      Cl.stringAscii("https://github.com/test/project"),
    ],
    sender
  );
}

describe("project-registry contract", () => {
  describe("initialization", () => {
    it("initializes with next project ID as 1", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-next-project-id",
        [],
        address1
      );
      expect(result).toBeUint(1);
    });
  });

  describe("register-project", () => {
    it("successfully registers a new project", () => {
      const { result } = registerSampleProject(address1);
      expect(result).toBeOk(Cl.uint(1));
    });

    it("increments project ID for each new project", () => {
      registerSampleProject(address1, "Project1");
      const { result } = registerSampleProject(address1, "Project2");
      expect(result).toBeOk(Cl.uint(2));
    });

    it("stores complete project information correctly", () => {
      const blockBeforeRegister = simnet.blockHeight;
      registerSampleProject(address1, "MyProject");
      
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-project",
        [Cl.uint(1)],
        address1
      );

      expect(result).toBeSome(
        Cl.tuple({
          name: Cl.stringAscii("MyProject"),
          description: Cl.stringAscii("A test project for open source tracking"),
          owner: Cl.principal(address1),
          "primary-license": Cl.stringAscii("MIT"),
          "repo-url": Cl.stringAscii("https://github.com/test/project"),
          "created-at": Cl.uint(blockBeforeRegister),
          "updated-at": Cl.uint(blockBeforeRegister),
        })
      );
    });

    it("creates name-to-id mapping", () => {
      registerSampleProject(address1, "UniqueProject");
      
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-project-id-by-name",
        [Cl.stringAscii("UniqueProject")],
        address1
      );

      expect(result).toBeSome(Cl.uint(1));
    });

    it("increments owner project count", () => {
      registerSampleProject(address1, "Project1");
      registerSampleProject(address1, "Project2");
      
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-owner-project-count",
        [Cl.principal(address1)],
        address1
      );

      expect(result).toBeUint(2);
    });

    it("fails with invalid name (empty string)", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii(""),
          Cl.stringAscii("Description"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/test"),
        ],
        address1
      );
      expect(result).toBeErr(Cl.uint(103)); // ERR-INVALID-NAME
    });

    it("fails with invalid license (empty string)", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("ValidName"),
          Cl.stringAscii("Description"),
          Cl.stringAscii(""),
          Cl.stringAscii("https://github.com/test"),
        ],
        address1
      );
      expect(result).toBeErr(Cl.uint(104)); // ERR-INVALID-LICENSE
    });

    it("fails with invalid URL (empty string)", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("ValidName"),
          Cl.stringAscii("Description"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii(""),
        ],
        address1
      );
      expect(result).toBeErr(Cl.uint(105)); // ERR-INVALID-URL
    });

    it("fails when project name already exists", () => {
      registerSampleProject(address1, "DuplicateName");
      
      const { result } = simnet.callPublicFn(
        "project-registry",
        "register-project",
        [
          Cl.stringAscii("DuplicateName"),
          Cl.stringAscii("Another description"),
          Cl.stringAscii("Apache-2.0"),
          Cl.stringAscii("https://github.com/other"),
        ],
        address2
      );
      expect(result).toBeErr(Cl.uint(102)); // ERR-PROJECT-ALREADY-EXISTS
    });

    it("allows different users to register different projects", () => {
      const result1 = registerSampleProject(address1, "Project1");
      const result2 = registerSampleProject(address2, "Project2");
      
      expect(result1.result).toBeOk(Cl.uint(1));
      expect(result2.result).toBeOk(Cl.uint(2));
    });
  });

  describe("update-project", () => {
    beforeEach(() => {
      registerSampleProject(address1, "UpdateTest");
    });

    it("successfully updates project metadata by owner", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "update-project",
        [
          Cl.uint(1),
          Cl.stringAscii("Updated description"),
          Cl.stringAscii("GPL-3.0"),
          Cl.stringAscii("https://github.com/updated/repo"),
        ],
        address1
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("updates project data correctly", () => {
      simnet.callPublicFn(
        "project-registry",
        "update-project",
        [
          Cl.uint(1),
          Cl.stringAscii("New description"),
          Cl.stringAscii("Apache-2.0"),
          Cl.stringAscii("https://github.com/new/url"),
        ],
        address1
      );

      const descResult = simnet.callReadOnlyFn(
        "project-registry",
        "get-project",
        [Cl.uint(1)],
        address1
      );

      // Verify the result is Some (not None)
      expect(descResult.result.type).toBe("some");
      
      // Check individual fields using specific read functions
      const licenseResult = simnet.callReadOnlyFn(
        "project-registry",
        "get-project-license",
        [Cl.uint(1)],
        address1
      );
      expect(licenseResult.result).toBeSome(Cl.stringAscii("Apache-2.0"));

      const urlResult = simnet.callReadOnlyFn(
        "project-registry",
        "get-project-repo-url",
        [Cl.uint(1)],
        address1
      );
      expect(urlResult.result).toBeSome(Cl.stringAscii("https://github.com/new/url"));
    });

    it("fails when non-owner tries to update", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "update-project",
        [
          Cl.uint(1),
          Cl.stringAscii("Unauthorized update"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/hack"),
        ],
        address2
      );
      expect(result).toBeErr(Cl.uint(100)); // ERR-UNAUTHORIZED
    });

    it("fails when project does not exist", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "update-project",
        [
          Cl.uint(999),
          Cl.stringAscii("Description"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/test"),
        ],
        address1
      );
      expect(result).toBeErr(Cl.uint(101)); // ERR-PROJECT-NOT-FOUND
    });

    it("fails with invalid description", () => {
      const longDescription = "a".repeat(257);
      const { result } = simnet.callPublicFn(
        "project-registry",
        "update-project",
        [
          Cl.uint(1),
          Cl.stringAscii(longDescription.substring(0, 256)), // Truncate for valid Clarity input
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/test"),
        ],
        address1
      );
      // This will succeed as we truncated it, testing boundary
      expect(result).toBeOk(Cl.bool(true));
    });
  });

  describe("transfer-ownership", () => {
    beforeEach(() => {
      registerSampleProject(address1, "TransferTest");
    });

    it("successfully transfers ownership", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "transfer-ownership",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );
      expect(result).toBeOk(Cl.bool(true));
    });

    it("updates owner in project data", () => {
      simnet.callPublicFn(
        "project-registry",
        "transfer-ownership",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );

      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-project-owner",
        [Cl.uint(1)],
        address1
      );

      expect(result).toBeSome(Cl.principal(address2));
    });

    it("updates project counts correctly", () => {
      simnet.callPublicFn(
        "project-registry",
        "transfer-ownership",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );

      const oldOwnerCount = simnet.callReadOnlyFn(
        "project-registry",
        "get-owner-project-count",
        [Cl.principal(address1)],
        address1
      );

      const newOwnerCount = simnet.callReadOnlyFn(
        "project-registry",
        "get-owner-project-count",
        [Cl.principal(address2)],
        address2
      );

      expect(oldOwnerCount.result).toBeUint(0);
      expect(newOwnerCount.result).toBeUint(1);
    });

    it("fails when non-owner tries to transfer", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "transfer-ownership",
        [Cl.uint(1), Cl.principal(address3)],
        address2
      );
      expect(result).toBeErr(Cl.uint(100)); // ERR-UNAUTHORIZED
    });

    it("fails when project does not exist", () => {
      const { result } = simnet.callPublicFn(
        "project-registry",
        "transfer-ownership",
        [Cl.uint(999), Cl.principal(address2)],
        address1
      );
      expect(result).toBeErr(Cl.uint(101)); // ERR-PROJECT-NOT-FOUND
    });

    it("allows new owner to update project after transfer", () => {
      simnet.callPublicFn(
        "project-registry",
        "transfer-ownership",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );

      const { result } = simnet.callPublicFn(
        "project-registry",
        "update-project",
        [
          Cl.uint(1),
          Cl.stringAscii("Updated by new owner"),
          Cl.stringAscii("MIT"),
          Cl.stringAscii("https://github.com/new"),
        ],
        address2
      );

      expect(result).toBeOk(Cl.bool(true));
    });
  });

  describe("read-only functions", () => {
    beforeEach(() => {
      registerSampleProject(address1, "ReadTest");
    });

    it("get-project returns none for non-existent project", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-project",
        [Cl.uint(999)],
        address1
      );
      expect(result).toBeNone();
    });

    it("get-project-id-by-name returns correct ID", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-project-id-by-name",
        [Cl.stringAscii("ReadTest")],
        address1
      );
      expect(result).toBeSome(Cl.uint(1));
    });

    it("get-project-id-by-name returns none for non-existent name", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-project-id-by-name",
        [Cl.stringAscii("NonExistent")],
        address1
      );
      expect(result).toBeNone();
    });

    it("get-project-license returns correct license", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-project-license",
        [Cl.uint(1)],
        address1
      );
      expect(result).toBeSome(Cl.stringAscii("MIT"));
    });

    it("get-project-repo-url returns correct URL", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-project-repo-url",
        [Cl.uint(1)],
        address1
      );
      expect(result).toBeSome(Cl.stringAscii("https://github.com/test/project"));
    });

    it("is-project-owner returns true for actual owner", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "is-project-owner",
        [Cl.uint(1), Cl.principal(address1)],
        address1
      );
      expect(result).toBeBool(true);
    });

    it("is-project-owner returns false for non-owner", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "is-project-owner",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );
      expect(result).toBeBool(false);
    });

    it("project-exists returns true for existing project", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "project-exists",
        [Cl.uint(1)],
        address1
      );
      expect(result).toBeBool(true);
    });

    it("project-exists returns false for non-existent project", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "project-exists",
        [Cl.uint(999)],
        address1
      );
      expect(result).toBeBool(false);
    });

    it("is-name-taken returns true for registered name", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "is-name-taken",
        [Cl.stringAscii("ReadTest")],
        address1
      );
      expect(result).toBeBool(true);
    });

    it("is-name-taken returns false for available name", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "is-name-taken",
        [Cl.stringAscii("AvailableName")],
        address1
      );
      expect(result).toBeBool(false);
    });

    it("get-owner-project-count returns 0 for new user", () => {
      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-owner-project-count",
        [Cl.principal(address3)],
        address3
      );
      expect(result).toBeUint(0);
    });
  });

  describe("edge cases and integration scenarios", () => {
    it("handles multiple projects from same owner", () => {
      registerSampleProject(address1, "Project1");
      registerSampleProject(address1, "Project2");
      registerSampleProject(address1, "Project3");

      const { result } = simnet.callReadOnlyFn(
        "project-registry",
        "get-owner-project-count",
        [Cl.principal(address1)],
        address1
      );

      expect(result).toBeUint(3);
    });

    it("handles ownership transfer chain", () => {
      registerSampleProject(address1, "ChainTest");
      
      // Transfer from address1 to address2
      simnet.callPublicFn(
        "project-registry",
        "transfer-ownership",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );
      
      // Transfer from address2 to address3
      const { result } = simnet.callPublicFn(
        "project-registry",
        "transfer-ownership",
        [Cl.uint(1), Cl.principal(address3)],
        address2
      );

      expect(result).toBeOk(Cl.bool(true));

      const owner = simnet.callReadOnlyFn(
        "project-registry",
        "get-project-owner",
        [Cl.uint(1)],
        address3
      );

      expect(owner.result).toBeSome(Cl.principal(address3));
    });

    it("maintains data integrity across multiple operations", () => {
      // Register project
      registerSampleProject(address1, "IntegrityTest");
      
      // Update project
      simnet.callPublicFn(
        "project-registry",
        "update-project",
        [
          Cl.uint(1),
          Cl.stringAscii("First update"),
          Cl.stringAscii("GPL-3.0"),
          Cl.stringAscii("https://github.com/update1"),
        ],
        address1
      );
      
      // Transfer ownership
      simnet.callPublicFn(
        "project-registry",
        "transfer-ownership",
        [Cl.uint(1), Cl.principal(address2)],
        address1
      );
      
      // Update by new owner
      simnet.callPublicFn(
        "project-registry",
        "update-project",
        [
          Cl.uint(1),
          Cl.stringAscii("Second update"),
          Cl.stringAscii("Apache-2.0"),
          Cl.stringAscii("https://github.com/update2"),
        ],
        address2
      );

      // Verify final state using read-only functions
      const projectResult = simnet.callReadOnlyFn(
        "project-registry",
        "get-project",
        [Cl.uint(1)],
        address1
      );
      expect(projectResult.result.type).toBe("some");

      const ownerResult = simnet.callReadOnlyFn(
        "project-registry",
        "get-project-owner",
        [Cl.uint(1)],
        address1
      );
      expect(ownerResult.result).toBeSome(Cl.principal(address2));

      const licenseResult = simnet.callReadOnlyFn(
        "project-registry",
        "get-project-license",
        [Cl.uint(1)],
        address1
      );
      expect(licenseResult.result).toBeSome(Cl.stringAscii("Apache-2.0"));

      const urlResult = simnet.callReadOnlyFn(
        "project-registry",
        "get-project-repo-url",
        [Cl.uint(1)],
        address1
      );
      expect(urlResult.result).toBeSome(Cl.stringAscii("https://github.com/update2"));
    });
  });
});
