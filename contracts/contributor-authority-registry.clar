;; contributor-authority-registry.clar
;; Contract #2: Contributor & Authority Registry
;; Manages contributor roles, project ownership, and authority for updating
;; releases, dependencies, and licenses. Cross-references the project-registry.

;; =====================
;; Constants & Errors
;; =====================

(define-constant CONTRACT-OWNER tx-sender)

(define-constant ERR-NOT-AUTHORIZED (err u200))
(define-constant ERR-PROJECT-NOT-FOUND (err u201))
(define-constant ERR-CONTRIBUTOR-EXISTS (err u202))
(define-constant ERR-CONTRIBUTOR-NOT-FOUND (err u203))
(define-constant ERR-INVALID-ROLE (err u204))
(define-constant ERR-CANNOT-REMOVE-OWNER (err u205))
(define-constant ERR-CONTRIBUTOR-REVOKED (err u206))

;; Role constants
(define-constant ROLE-OWNER "owner")
(define-constant ROLE-MAINTAINER "maintainer")
(define-constant ROLE-CONTRIBUTOR "contributor")

;; Status constants
(define-constant STATUS-ACTIVE "active")
(define-constant STATUS-REVOKED "revoked")

;; =====================
;; Data Maps
;; =====================

;; Contributors registry
(define-map contributors
  { project-id: uint, contributor: principal }
  {
    role: (string-ascii 32),
    joined-at: uint,
    status: (string-ascii 16)
  }
)

;; Track total contributor count per project
(define-map project-contributor-count
  { project-id: uint }
  { count: uint }
)

;; =====================
;; Private Functions
;; =====================

;; Validate role string
(define-private (is-valid-role (role (string-ascii 32)))
  (or
    (is-eq role ROLE-OWNER)
    (is-eq role ROLE-MAINTAINER)
    (is-eq role ROLE-CONTRIBUTOR)
  )
)

;; Check if a principal has at least maintainer privileges
(define-private (is-maintainer-or-above (project-id uint) (caller principal))
  (match (map-get? contributors { project-id: project-id, contributor: caller })
    contributor-data
      (and
        (is-eq (get status contributor-data) STATUS-ACTIVE)
        (or
          (is-eq (get role contributor-data) ROLE-OWNER)
          (is-eq (get role contributor-data) ROLE-MAINTAINER)
        )
      )
    false
  )
)

;; =====================
;; Read-Only Functions
;; =====================

;; Get contributor info
(define-read-only (get-contributor (project-id uint) (contributor principal))
  (map-get? contributors { project-id: project-id, contributor: contributor })
)

;; Get contributor count for a project
(define-read-only (get-contributor-count (project-id uint))
  (default-to { count: u0 }
    (map-get? project-contributor-count { project-id: project-id })
  )
)

;; Check if a principal is an active contributor to a project
(define-read-only (is-active-contributor (project-id uint) (contributor principal))
  (match (map-get? contributors { project-id: project-id, contributor: contributor })
    contributor-data (is-eq (get status contributor-data) STATUS-ACTIVE)
    false
  )
)

;; Check if a principal is the owner of a project (in contributor registry)
(define-read-only (is-owner (project-id uint) (caller principal))
  (match (map-get? contributors { project-id: project-id, contributor: caller })
    contributor-data
      (and
        (is-eq (get status contributor-data) STATUS-ACTIVE)
        (is-eq (get role contributor-data) ROLE-OWNER)
      )
    false
  )
)

;; Check if a principal can manage the project (owner or maintainer)
(define-read-only (can-manage-project (project-id uint) (caller principal))
  (is-maintainer-or-above project-id caller)
)

;; Get role for a contributor
(define-read-only (get-role (project-id uint) (contributor principal))
  (match (map-get? contributors { project-id: project-id, contributor: contributor })
    contributor-data (some (get role contributor-data))
    none
  )
)

;; =====================
;; Public Functions
;; =====================

;; Initialize project owner in the contributor registry
;; Called after a project is registered in the project-registry contract
(define-public (initialize-project-owner (project-id uint))
  (begin
    ;; Verify project exists in the project registry
    (asserts!
      (contract-call? .project-registry project-exists project-id)
      ERR-PROJECT-NOT-FOUND
    )
    ;; Verify caller is the actual project owner
    (asserts!
      (contract-call? .project-registry is-project-owner project-id tx-sender)
      ERR-NOT-AUTHORIZED
    )
    ;; Ensure the owner hasn't been registered yet
    (asserts!
      (is-none (map-get? contributors { project-id: project-id, contributor: tx-sender }))
      ERR-CONTRIBUTOR-EXISTS
    )

    ;; Register as owner
    (map-set contributors
      { project-id: project-id, contributor: tx-sender }
      {
        role: ROLE-OWNER,
        joined-at: burn-block-height,
        status: STATUS-ACTIVE
      }
    )

    ;; Initialize contributor count
    (map-set project-contributor-count
      { project-id: project-id }
      { count: u1 }
    )

    (ok true)
  )
)

;; Add a contributor to a project (only owner or maintainer)
(define-public (add-contributor
    (project-id uint)
    (new-contributor principal)
    (role (string-ascii 32))
  )
  (let
    (
      (current-count (get count (get-contributor-count project-id)))
    )
    ;; Verify project exists
    (asserts!
      (contract-call? .project-registry project-exists project-id)
      ERR-PROJECT-NOT-FOUND
    )
    ;; Only maintainer or above can add contributors
    (asserts! (is-maintainer-or-above project-id tx-sender) ERR-NOT-AUTHORIZED)
    ;; Validate role
    (asserts! (is-valid-role role) ERR-INVALID-ROLE)
    ;; Only owners can add other owners or maintainers
    (asserts!
      (or
        (is-eq role ROLE-CONTRIBUTOR)
        (is-owner project-id tx-sender)
      )
      ERR-NOT-AUTHORIZED
    )
    ;; Ensure contributor doesn't already exist
    (asserts!
      (is-none (map-get? contributors { project-id: project-id, contributor: new-contributor }))
      ERR-CONTRIBUTOR-EXISTS
    )

    ;; Add the contributor
    (map-set contributors
      { project-id: project-id, contributor: new-contributor }
      {
        role: role,
        joined-at: burn-block-height,
        status: STATUS-ACTIVE
      }
    )

    ;; Increment count
    (map-set project-contributor-count
      { project-id: project-id }
      { count: (+ current-count u1) }
    )

    (ok true)
  )
)

;; Update a contributor's role (only owner)
(define-public (update-contributor-role
    (project-id uint)
    (contributor principal)
    (new-role (string-ascii 32))
  )
  (let
    (
      (contributor-data (unwrap! (map-get? contributors { project-id: project-id, contributor: contributor }) ERR-CONTRIBUTOR-NOT-FOUND))
    )
    ;; Only owner can change roles
    (asserts! (is-owner project-id tx-sender) ERR-NOT-AUTHORIZED)
    ;; Validate new role
    (asserts! (is-valid-role new-role) ERR-INVALID-ROLE)
    ;; Cannot change the role of the project owner via this function
    (asserts! (not (is-eq (get role contributor-data) ROLE-OWNER)) ERR-CANNOT-REMOVE-OWNER)

    ;; Update role
    (map-set contributors
      { project-id: project-id, contributor: contributor }
      (merge contributor-data { role: new-role })
    )

    (ok true)
  )
)

;; Revoke a contributor's access (only owner)
(define-public (revoke-contributor
    (project-id uint)
    (contributor principal)
  )
  (let
    (
      (contributor-data (unwrap! (map-get? contributors { project-id: project-id, contributor: contributor }) ERR-CONTRIBUTOR-NOT-FOUND))
    )
    ;; Only owner can revoke access
    (asserts! (is-owner project-id tx-sender) ERR-NOT-AUTHORIZED)
    ;; Cannot revoke the owner
    (asserts! (not (is-eq (get role contributor-data) ROLE-OWNER)) ERR-CANNOT-REMOVE-OWNER)

    ;; Set status to revoked
    (map-set contributors
      { project-id: project-id, contributor: contributor }
      (merge contributor-data { status: STATUS-REVOKED })
    )

    (ok true)
  )
)
