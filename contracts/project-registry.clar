;; title: project-registry
;; version: 1.0.0
;; summary: Records and manages open-source software projects with metadata, ownership, and licensing information
;; description: This contract serves as the root registry for all open-source software projects.
;;              It stores project metadata including name, description, owner, primary license, repository URL,
;;              and creation timestamp. All other contracts in the system reference this registry for project
;;              validation and lookup. Only project owners can update their project information.

;; ============================================
;; Constants - Error Codes
;; ============================================

(define-constant ERR-UNAUTHORIZED (err u100))
(define-constant ERR-PROJECT-NOT-FOUND (err u101))
(define-constant ERR-PROJECT-ALREADY-EXISTS (err u102))
(define-constant ERR-INVALID-NAME (err u103))
(define-constant ERR-INVALID-LICENSE (err u104))
(define-constant ERR-INVALID-URL (err u105))
(define-constant ERR-INVALID-DESCRIPTION (err u106))

;; ============================================
;; Constants - Validation Limits
;; ============================================

(define-constant MIN-NAME-LENGTH u1)
(define-constant MAX-NAME-LENGTH u64)
(define-constant MAX-DESCRIPTION-LENGTH u256)
(define-constant MAX-LICENSE-LENGTH u32)
(define-constant MAX-URL-LENGTH u128)

;; ============================================
;; Data Variables
;; ============================================

;; Counter for generating unique project IDs
(define-data-var next-project-id uint u1)

;; ============================================
;; Data Maps
;; ============================================

;; Main project registry mapping project IDs to project details
(define-map projects
  { project-id: uint }
  {
    name: (string-ascii 64),
    description: (string-ascii 256),
    owner: principal,
    primary-license: (string-ascii 32),
    repo-url: (string-ascii 128),
    created-at: uint,
    updated-at: uint
  }
)

;; Reverse lookup: project name to project ID
;; This prevents duplicate project names and enables quick lookups
(define-map project-name-to-id
  { name: (string-ascii 64) }
  { project-id: uint }
)

;; Lookup by owner: maps owner principal to list of project IDs they own
;; Note: In production, this would be better handled with a more sophisticated indexing solution
;; For now, we track the count of projects per owner
(define-map owner-project-count
  { owner: principal }
  { count: uint }
)

;; ============================================
;; Private Functions
;; ============================================

;; Validates that a string is within specified length bounds
;; @param str: The string to validate
;; @param min-length: Minimum acceptable length
;; @param max-length: Maximum acceptable length
;; @returns: true if valid, false otherwise
(define-private (is-valid-string-length (str (string-ascii 256)) (min-length uint) (max-length uint))
  (let
    (
      (str-length (len str))
    )
    (and
      (>= str-length min-length)
      (<= str-length max-length)
    )
  )
)

;; Validates project name format and length
;; @param name: Project name to validate
;; @returns: true if valid, false otherwise
(define-private (is-valid-name (name (string-ascii 64)))
  (is-valid-string-length name MIN-NAME-LENGTH MAX-NAME-LENGTH)
)

;; Validates license identifier format and length
;; @param license: License identifier to validate (e.g., SPDX code)
;; @returns: true if valid, false otherwise
(define-private (is-valid-license (license (string-ascii 32)))
  (and
    (> (len license) u0)
    (<= (len license) MAX-LICENSE-LENGTH)
  )
)

;; Validates repository URL format and length
;; @param url: Repository URL to validate
;; @returns: true if valid, false otherwise
(define-private (is-valid-url (url (string-ascii 128)))
  (and
    (> (len url) u0)
    (<= (len url) MAX-URL-LENGTH)
  )
)

;; Validates project description length
;; @param description: Project description to validate
;; @returns: true if valid, false otherwise
(define-private (is-valid-description (description (string-ascii 256)))
  (<= (len description) MAX-DESCRIPTION-LENGTH)
)

;; Increments the project count for an owner
;; @param owner: The principal whose count to increment
(define-private (increment-owner-count (owner principal))
  (let
    (
      (current-count (default-to u0 (get count (map-get? owner-project-count { owner: owner }))))
    )
    (map-set owner-project-count
      { owner: owner }
      { count: (+ current-count u1) }
    )
  )
)

;; ============================================
;; Public Functions
;; ============================================

;; Registers a new open-source software project
;; @param name: Project name (1-64 ASCII characters)
;; @param description: Project description (0-256 ASCII characters)
;; @param primary-license: SPDX or OSI license identifier (1-32 ASCII characters)
;; @param repo-url: Repository URL (1-128 ASCII characters)
;; @returns: (ok project-id) on success, error code on failure
(define-public (register-project
    (name (string-ascii 64))
    (description (string-ascii 256))
    (primary-license (string-ascii 32))
    (repo-url (string-ascii 128))
  )
  (let
    (
      (project-id (var-get next-project-id))
      (caller tx-sender)
      (current-block burn-block-height)
    )
    ;; Validate inputs
    (asserts! (is-valid-name name) ERR-INVALID-NAME)
    (asserts! (is-valid-description description) ERR-INVALID-DESCRIPTION)
    (asserts! (is-valid-license primary-license) ERR-INVALID-LICENSE)
    (asserts! (is-valid-url repo-url) ERR-INVALID-URL)
    
    ;; Check if project name already exists
    (asserts! (is-none (map-get? project-name-to-id { name: name })) ERR-PROJECT-ALREADY-EXISTS)
    
    ;; Store project data
    (map-set projects
      { project-id: project-id }
      {
        name: name,
        description: description,
        owner: caller,
        primary-license: primary-license,
        repo-url: repo-url,
        created-at: current-block,
        updated-at: current-block
      }
    )
    
    ;; Store name-to-id mapping
    (map-set project-name-to-id
      { name: name }
      { project-id: project-id }
    )
    
    ;; Update owner's project count
    (increment-owner-count caller)
    
    ;; Increment project ID counter for next project
    (var-set next-project-id (+ project-id u1))
    
    (ok project-id)
  )
)

;; Updates project metadata (only callable by project owner)
;; @param project-id: ID of the project to update
;; @param description: New project description
;; @param primary-license: New primary license identifier
;; @param repo-url: New repository URL
;; @returns: (ok true) on success, error code on failure
(define-public (update-project
    (project-id uint)
    (description (string-ascii 256))
    (primary-license (string-ascii 32))
    (repo-url (string-ascii 128))
  )
  (let
    (
      (project (unwrap! (map-get? projects { project-id: project-id }) ERR-PROJECT-NOT-FOUND))
      (caller tx-sender)
      (current-block burn-block-height)
    )
    ;; Verify caller is the project owner
    (asserts! (is-eq caller (get owner project)) ERR-UNAUTHORIZED)
    
    ;; Validate inputs
    (asserts! (is-valid-description description) ERR-INVALID-DESCRIPTION)
    (asserts! (is-valid-license primary-license) ERR-INVALID-LICENSE)
    (asserts! (is-valid-url repo-url) ERR-INVALID-URL)
    
    ;; Update project data (name cannot be changed to prevent naming conflicts)
    (map-set projects
      { project-id: project-id }
      (merge project {
        description: description,
        primary-license: primary-license,
        repo-url: repo-url,
        updated-at: current-block
      })
    )
    
    (ok true)
  )
)

;; Transfers project ownership to a new owner (only callable by current owner)
;; @param project-id: ID of the project to transfer
;; @param new-owner: Principal of the new owner
;; @returns: (ok true) on success, error code on failure
(define-public (transfer-ownership
    (project-id uint)
    (new-owner principal)
  )
  (let
    (
      (project (unwrap! (map-get? projects { project-id: project-id }) ERR-PROJECT-NOT-FOUND))
      (caller tx-sender)
      (current-block burn-block-height)
    )
    ;; Verify caller is the project owner
    (asserts! (is-eq caller (get owner project)) ERR-UNAUTHORIZED)
    
    ;; Update project owner
    (map-set projects
      { project-id: project-id }
      (merge project {
        owner: new-owner,
        updated-at: current-block
      })
    )
    
    ;; Update project counts (decrement old owner, increment new owner)
    (let
      (
        (old-owner-count (default-to u0 (get count (map-get? owner-project-count { owner: caller }))))
      )
      (map-set owner-project-count
        { owner: caller }
        { count: (- old-owner-count u1) }
      )
    )
    (increment-owner-count new-owner)
    
    (ok true)
  )
)

;; ============================================
;; Read-Only Functions
;; ============================================

;; Retrieves complete project information by project ID
;; @param project-id: ID of the project to retrieve
;; @returns: (some project-data) if found, none otherwise
(define-read-only (get-project (project-id uint))
  (map-get? projects { project-id: project-id })
)

;; Retrieves project ID by project name
;; @param name: Name of the project
;; @returns: (some project-id) if found, none otherwise
(define-read-only (get-project-id-by-name (name (string-ascii 64)))
  (get project-id (map-get? project-name-to-id { name: name }))
)

;; Retrieves the owner of a project
;; @param project-id: ID of the project
;; @returns: (some owner-principal) if found, none otherwise
(define-read-only (get-project-owner (project-id uint))
  (get owner (map-get? projects { project-id: project-id }))
)

;; Retrieves the primary license of a project
;; @param project-id: ID of the project
;; @returns: (some license-string) if found, none otherwise
(define-read-only (get-project-license (project-id uint))
  (get primary-license (map-get? projects { project-id: project-id }))
)

;; Retrieves the repository URL of a project
;; @param project-id: ID of the project
;; @returns: (some url-string) if found, none otherwise
(define-read-only (get-project-repo-url (project-id uint))
  (get repo-url (map-get? projects { project-id: project-id }))
)

;; Gets the total number of projects owned by a specific principal
;; @param owner: Principal to check
;; @returns: Number of projects owned
(define-read-only (get-owner-project-count (owner principal))
  (default-to u0 (get count (map-get? owner-project-count { owner: owner })))
)

;; Gets the next project ID that will be assigned
;; @returns: The next project ID
(define-read-only (get-next-project-id)
  (var-get next-project-id)
)

;; Checks if a principal is the owner of a specific project
;; @param project-id: ID of the project to check
;; @param address: Principal to verify
;; @returns: true if address is the owner, false otherwise
(define-read-only (is-project-owner (project-id uint) (address principal))
  (match (map-get? projects { project-id: project-id })
    project (is-eq address (get owner project))
    false
  )
)

;; Checks if a project exists
;; @param project-id: ID of the project to check
;; @returns: true if project exists, false otherwise
(define-read-only (project-exists (project-id uint))
  (is-some (map-get? projects { project-id: project-id }))
)

;; Checks if a project name is already taken
;; @param name: Project name to check
;; @returns: true if name is taken, false if available
(define-read-only (is-name-taken (name (string-ascii 64)))
  (is-some (map-get? project-name-to-id { name: name }))
)

