;; project-registry.clar
;; Contract #1: Project Registry
;; Records each open-source software project as a unique entry with metadata,
;; owner, URLs, and primary license. Serves as the root index for all contracts.

;; =====================
;; Constants & Errors
;; =====================

(define-constant CONTRACT-OWNER tx-sender)

(define-constant ERR-NOT-AUTHORIZED (err u100))
(define-constant ERR-PROJECT-EXISTS (err u101))
(define-constant ERR-PROJECT-NOT-FOUND (err u102))
(define-constant ERR-INVALID-NAME (err u103))
(define-constant ERR-INVALID-LICENSE (err u104))

;; =====================
;; Data Variables
;; =====================

(define-data-var next-project-id uint u1)

;; =====================
;; Data Maps
;; =====================

;; Primary project registry
(define-map projects
  { project-id: uint }
  {
    name: (string-ascii 64),
    description: (string-ascii 256),
    owner: principal,
    primary-license: (string-ascii 32),
    repo-url: (string-ascii 128),
    created-at: uint,
    is-active: bool
  }
)

;; Reverse lookup: project name to ID (prevents duplicate names)
(define-map project-names
  { name: (string-ascii 64) }
  { project-id: uint }
)

;; =====================
;; Read-Only Functions
;; =====================

;; Get a project by its ID
(define-read-only (get-project (project-id uint))
  (map-get? projects { project-id: project-id })
)

;; Get the next project ID (useful for clients)
(define-read-only (get-next-project-id)
  (var-get next-project-id)
)

;; Get project ID by name
(define-read-only (get-project-id-by-name (name (string-ascii 64)))
  (map-get? project-names { name: name })
)

;; Check if a project exists
(define-read-only (project-exists (project-id uint))
  (is-some (map-get? projects { project-id: project-id }))
)

;; Get project owner
(define-read-only (get-project-owner (project-id uint))
  (match (map-get? projects { project-id: project-id })
    project (some (get owner project))
    none
  )
)

;; Check if caller is project owner
(define-read-only (is-project-owner (project-id uint) (caller principal))
  (match (map-get? projects { project-id: project-id })
    project (is-eq (get owner project) caller)
    false
  )
)

;; =====================
;; Public Functions
;; =====================

;; Register a new project
(define-public (register-project
    (name (string-ascii 64))
    (description (string-ascii 256))
    (primary-license (string-ascii 32))
    (repo-url (string-ascii 128))
  )
  (let
    (
      (project-id (var-get next-project-id))
    )
    ;; Validate name is not empty
    (asserts! (> (len name) u0) ERR-INVALID-NAME)
    ;; Validate license is not empty
    (asserts! (> (len primary-license) u0) ERR-INVALID-LICENSE)
    ;; Ensure project name is unique
    (asserts! (is-none (map-get? project-names { name: name })) ERR-PROJECT-EXISTS)

    ;; Insert the project
    (map-set projects
      { project-id: project-id }
      {
        name: name,
        description: description,
        owner: tx-sender,
        primary-license: primary-license,
        repo-url: repo-url,
        created-at: burn-block-height,
        is-active: true
      }
    )

    ;; Register the name for uniqueness
    (map-set project-names
      { name: name }
      { project-id: project-id }
    )

    ;; Increment the next project ID
    (var-set next-project-id (+ project-id u1))

    (ok project-id)
  )
)

;; Update project metadata (only owner)
(define-public (update-project
    (project-id uint)
    (new-description (string-ascii 256))
    (new-repo-url (string-ascii 128))
  )
  (let
    (
      (project (unwrap! (map-get? projects { project-id: project-id }) ERR-PROJECT-NOT-FOUND))
    )
    ;; Only the project owner can update
    (asserts! (is-eq (get owner project) tx-sender) ERR-NOT-AUTHORIZED)

    ;; Update project
    (map-set projects
      { project-id: project-id }
      (merge project {
        description: new-description,
        repo-url: new-repo-url
      })
    )

    (ok true)
  )
)

;; Update primary license (only owner)
(define-public (update-primary-license
    (project-id uint)
    (new-license (string-ascii 32))
  )
  (let
    (
      (project (unwrap! (map-get? projects { project-id: project-id }) ERR-PROJECT-NOT-FOUND))
    )
    ;; Only the project owner can update the license
    (asserts! (is-eq (get owner project) tx-sender) ERR-NOT-AUTHORIZED)
    ;; Validate new license is not empty
    (asserts! (> (len new-license) u0) ERR-INVALID-LICENSE)

    ;; Update project license
    (map-set projects
      { project-id: project-id }
      (merge project {
        primary-license: new-license
      })
    )

    (ok true)
  )
)

;; Transfer project ownership (only current owner)
(define-public (transfer-ownership
    (project-id uint)
    (new-owner principal)
  )
  (let
    (
      (project (unwrap! (map-get? projects { project-id: project-id }) ERR-PROJECT-NOT-FOUND))
    )
    ;; Only the current owner can transfer
    (asserts! (is-eq (get owner project) tx-sender) ERR-NOT-AUTHORIZED)

    ;; Update owner
    (map-set projects
      { project-id: project-id }
      (merge project {
        owner: new-owner
      })
    )

    (ok true)
  )
)

;; Deactivate a project (only owner)
(define-public (deactivate-project (project-id uint))
  (let
    (
      (project (unwrap! (map-get? projects { project-id: project-id }) ERR-PROJECT-NOT-FOUND))
    )
    ;; Only the project owner can deactivate
    (asserts! (is-eq (get owner project) tx-sender) ERR-NOT-AUTHORIZED)

    ;; Deactivate project
    (map-set projects
      { project-id: project-id }
      (merge project {
        is-active: false
      })
    )

    (ok true)
  )
)
