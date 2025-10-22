
## Project: Blockchain-Based Open Source Software Dependency License Tracker

### Overview
This project delivers open-source license compliance assurance and dependency tracking, immutably on-chain. Every software project is recorded with its direct and transitive dependencies, including license metadata. The system enables reliable validation of license terms and tracking of software reuse using modular, auditable Clarity smart contracts on Stacks.

### Problem Statement
License and dependency sprawl threatens the legal integrity of open source projects. Manual tracking is error-prone, and off-chain solutions are fragmented. There is no single trustworthy source for historical and live dependency/license data—a problem for users, maintainers, and auditors.

### Goals
- Store, audit, and track open-source software projects, including dependencies and license types, immutably.
- Enable real-time license compliance checks for any chain of dependencies.
- Allow contributors to append new releases, update license info, or fork with traceable provenance.
- Prevent unauthorized modifications, enforce clear role boundaries, and support upgradability.

---

## Contract #1: Project Registry Contract

### Purpose
Records each open source software project as a unique entry, including project metadata, owner, URLs, and primary license.

### Data Structure
```

(define-map projects
((project-id uint))
((name (string-ascii 64))
(description (string-ascii 256))
(owner principal)
(primary-license (string-ascii 32)) ;; SPDX or OSI name
(repo-url (string-ascii 128))
(created-at uint)
)
)

```

### Justification
The root directory for all software projects, supporting software registration, updates, and provenance. All other contracts reference this registry for project lookup and validation.

---

## Contract #2: Dependency Tracker Contract

### Purpose
Stores the directed acyclic graph of dependency relations between registered projects (direct and transitive). Each relationship includes source, dependency, and release info.

### Data Structure
```

(define-map dependencies
((from-project-id uint) (to-project-id uint))
((added-at uint)
(release-tag (string-ascii 32)) ;; e.g., "v2.3.0"
(relation-type (string-ascii 16)) ;; "direct", "transitive"
)
)

```

### Justification
Efficiently traverses dependency graphs, enabling module-level license analysis, automated compliance checks, and transparent lineage for forks/derivatives.

---

## Contract #3: License Metadata & Compliance Contract

### Purpose
Tracks specific license types for projects/releases and flags compliance risks among dependency chains (e.g., identifying incompatible licenses, copyleft violations).

### Data Structure
```

(define-map licenses
((project-id uint) (release-tag (string-ascii 32)))
((license-type (string-ascii 32))      ;; SPDX code
(additional-terms (string-ascii 128)) ;; e.g., custom restrictions
(compliance-status (string-ascii 16)) ;; "ok", "conflict", "warning"
(last-checked uint)
)
)

```

### Justification
Allows auditors, maintainers, and users to instantly verify license compatibility across chains of dependencies, supporting automated compliance and risk notification.

---

## Contract #4: Release & Provenance Log Contract

### Purpose
Records major and minor releases, forks, and provenance changes for software projects. Each release/fork is cryptographically linked to parent(s) and includes hash and metadata for auditing.

### Data Structure
```

(define-map releases
((release-id uint))
((project-id uint)
(release-tag (string-ascii 32))
(release-hash (buff 32))           ;; code hash (commit or archive)
(parent-release-id uint)            ;; reference to earlier release (0 for initial)
(issuer principal)
(timestamp uint)
(release-notes (string-ascii 256))
)
)

```

### Justification
Enables full audit trail of project evolution, fork history, and release lineage. Facilitates reproducibility and independent verification.

---

## Contract #5: Contributor & Authority Registry

### Purpose
Manages contributor roles, project ownership, and authority for updating releases, dependencies, and licenses.

### Data Structure
```

(define-map contributors
((project-id uint) (principal principal))
((role (string-ascii 32))       ;; "owner", "maintainer", "contributor"
(joined-at uint)
(status (string-ascii 16))     ;; "active", "revoked"
)
)

```

### Justification
Ensures only approved actors can append releases, change license info, or manage dependency edges. Provides auditability for contributor provenance and reduces risk of unauthorized changes.

---

## Modular Design Rationale

- **Isolation:** Each contract governs one core domain—project, dependency, license, release, authority.
- **Composability:** Upgrades/additions occur without cross-domain rework. Contracts are parameterized and future-proofed.
- **Stack Best Practices:** Avoid hardcoding (use configurable parameters), handle return values and errors explicitly, and use burn-block-height for timestamps.
- **Security:** Auditability, access control, and immutable provenance are enforced at the contract level by Clarity’s non-Turing completeness.

---

## Deployment Order & Importance

| Order | Contract               | Importance                      |
|-------|------------------------|---------------------------------|
| 1     | Project Registry       | Root index, all other reference |
| 2     | Contributor & Authority| Access control, security        |
| 3     | Release & Provenance   | History log, tracking           |
| 4     | Dependency Tracker     | Compliance and reuse            |
| 5     | License Metadata       | Legal clarity, compliance check |

---

## User Roles

- **Project Owner**: Registers software, manages primary license, and delegates roles.
- **Maintainer/Contributor**: Updates releases/dependencies, subject to registry.
- **Auditor/Legal Team**: Verifies license chains, performs compliance checks.
- **End User**: Retrieves project, dependency, and license info for due diligence.

---

## Non-Functional Requirements

- **Security**: Role-based and provenance-based update permissions.
- **Auditability**: Full chain-of-custody for projects, dependencies, licenses, and contributors.
- **Scalability**: Data structures for large-scale OSS ecosystems.
- **Compliance**: SPDX/OSI compliance, with on-chain license flagging and warnings.

---

## Technology Stack

- **Smart Contracts**: Clarity modular contracts, Stacks blockchain, using burn-block-height/time values.
- **Frontend**: Stacks JS integration for project discovery, license audit, and contributors’ dashboard.
- **Off-Chain Storage (optional)**: Link release archives and docs via IPFS/Arweave; only hashes and metadata on-chain.
- **Security Tools**: Static analysis via Stacy, production-ready deployment checklist, and robust error handling/validation.
```

