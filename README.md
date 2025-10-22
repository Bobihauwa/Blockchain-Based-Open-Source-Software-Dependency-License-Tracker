# Blockchain-Based Open Source Software Dependency License Tracker

A comprehensive on-chain solution for tracking open-source software dependencies, licenses, and compliance using Clarity smart contracts on the Stacks blockchain.

## Overview

This project provides immutable, blockchain-based tracking of open-source software projects, their dependencies, license metadata, and release provenance. It enables reliable validation of license terms and tracking of software reuse through modular, auditable smart contracts.

## Problem Statement

License and dependency sprawl threatens the legal integrity of open source projects. Manual tracking is error-prone, and off-chain solutions are fragmented. This system provides a single trustworthy source for historical and live dependency/license data for users, maintainers, and auditors.

## Features

- **Immutable Project Registry**: Store and track open-source software projects with metadata, owners, and primary licenses
- **Dependency Tracking**: Maintain directed acyclic graphs of dependency relationships (direct and transitive)
- **License Compliance**: Track license types and flag compatibility issues across dependency chains
- **Release Provenance**: Record full audit trails of project releases, forks, and evolution
- **Access Control**: Role-based permissions for project owners, maintainers, and contributors

## Smart Contracts

The system consists of five modular Clarity smart contracts:

### 1. Project Registry Contract (`project-registry.clar`)
Records each open-source software project with metadata, owner information, URLs, and primary license. Serves as the root directory for all software projects.

### 2. Contributor & Authority Registry (`contributor-authority-registry.clar`)
Manages contributor roles, project ownership, and authority for updating releases, dependencies, and licenses. Ensures only approved actors can modify project data.

### 3. Release & Provenance Log Contract (`release-provenance-log.clar`)
Records releases, forks, and provenance changes with cryptographic linking to parent releases. Enables full audit trails and reproducibility.

### 4. Dependency Tracker Contract (`dependency-tracker.clar`)
Stores directed acyclic graphs of dependency relations between projects, enabling module-level license analysis and compliance checks.

### 5. License Metadata & Compliance Contract (`license-metadata-compliance.clar`)
Tracks license types for projects/releases and flags compliance risks among dependency chains, identifying incompatible licenses and copyleft violations.

## Architecture

### Modular Design Rationale

- **Isolation**: Each contract governs one core domain—project, dependency, license, release, or authority
- **Composability**: Upgrades and additions occur without cross-domain rework
- **Stack Best Practices**: Configurable parameters, explicit error handling, and burn-block-height for timestamps
- **Security**: Auditability, access control, and immutable provenance enforced by Clarity's design

### Deployment Order

1. Project Registry (root index)
2. Contributor & Authority (access control)
3. Release & Provenance (history log)
4. Dependency Tracker (compliance tracking)
5. License Metadata (legal clarity)

## User Roles

- **Project Owner**: Registers software, manages primary license, delegates roles
- **Maintainer/Contributor**: Updates releases and dependencies (subject to permissions)
- **Auditor/Legal Team**: Verifies license chains, performs compliance checks
- **End User**: Retrieves project, dependency, and license information

## Prerequisites

- [Clarinet](https://github.com/hirosystems/clarinet) - Clarity runtime and development tool
- [Node.js](https://nodejs.org/) (v16 or higher) - For running tests
- [Git](https://git-scm.com/) - Version control

## Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd Blockchain-Based-Open-Source-Software-Dependency-License-Tracker
```

2. Install dependencies:
```bash
npm install
```

3. Verify Clarinet installation:
```bash
clarinet --version
```

## Development

### Running Tests

Run all tests:
```bash
npm test
```

Run tests with coverage and cost reports:
```bash
npm run test:report
```

Watch mode for continuous testing:
```bash
npm run test:watch
```

### Contract Validation

Check all contracts for syntax and type errors:
```bash
clarinet check
```

### Local Console

Start an interactive Clarity console:
```bash
clarinet console
```

## Project Structure

```
.
├── contracts/              # Clarity smart contracts
│   ├── project-registry.clar
│   ├── contributor-authority-registry.clar
│   ├── release-provenance-log.clar
│   ├── dependency-tracker.clar
│   └── license-metadata-compliance.clar
├── tests/                  # Unit tests
│   ├── project-registry.test.ts
│   ├── contributor-authority-registry.test.ts
│   ├── release-provenance-log.test.ts
│   ├── dependency-tracker.test.ts
│   └── license-metadata-compliance.test.ts
├── settings/              # Network configurations
├── Clarinet.toml          # Clarinet project configuration
├── package.json           # Node.js dependencies
└── README.md              # This file
```

## Testing Strategy

Each contract includes comprehensive unit tests covering:
- Happy path scenarios
- Edge cases and boundary conditions
- Error conditions and validation
- Access control and permissions
- Gas efficiency and optimization

## Non-Functional Requirements

- **Security**: Role-based and provenance-based update permissions
- **Auditability**: Full chain-of-custody for projects, dependencies, licenses, and contributors
- **Scalability**: Data structures designed for large-scale OSS ecosystems
- **Compliance**: SPDX/OSI compliance with on-chain license flagging and warnings

## Technology Stack

- **Smart Contracts**: Clarity (Stacks blockchain)
- **Testing**: Vitest with Clarinet SDK
- **Frontend Integration**: Stacks.js (for dApp development)
- **Off-Chain Storage**: IPFS/Arweave links (hashes and metadata on-chain)

## Contributing

Contributions are welcome! Please follow these guidelines:

1. Fork the repository
2. Create a feature branch
3. Write comprehensive tests for new functionality
4. Ensure all tests pass with `npm test`
5. Validate contracts with `clarinet check`
6. Submit a pull request

## License

[Specify your license here]

## Security

This project follows Clarity best practices for secure smart contract development:
- Non-Turing complete design prevents infinite loops
- Explicit return values and error handling
- Role-based access control
- Immutable data provenance
- Static analysis via Clarinet

For security concerns, please contact [security contact].

## Resources

- [Clarity Language Book](https://book.clarity-lang.org/)
- [Stacks Documentation](https://docs.stacks.co/)
- [Clarinet Documentation](https://docs.hiro.so/clarinet)
- [Stacks.js Documentation](https://stacks.js.org/)

## Roadmap

- [ ] Core contract implementation
- [ ] Comprehensive test coverage
- [ ] Frontend dApp interface
- [ ] IPFS integration for release artifacts
- [ ] Automated compliance checking tool
- [ ] API for off-chain indexing
- [ ] Documentation portal

## Support

For questions and support:
- Open an issue on GitHub
- Join the Stacks Discord community
- Check the documentation

---

Built with ❤️ using Clarity and the Stacks blockchain.
