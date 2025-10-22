;; title: contributor-authority-registry
;; version: 1.0.0
;; summary: Manages contributor roles, project ownership, and authority for updating releases, dependencies, and licenses
;; description: This contract provides role-based access control for the open-source software dependency tracker.
;;              It manages contributor roles (owner, maintainer, contributor), tracks their status (active, revoked),
;;              and ensures only approved actors can modify project data. Only project owners can manage contributors.

;; ============================================
;; Constants - Error Codes
;; ============================================

(define-constant ERR-UNAUTHORIZED (err u200))
(define-constant ERR-PROJECT-NOT-FOUND (err u201))
(define-constant ERR-CONTRIBUTOR-NOT-FOUND (err u202))
(define-constant ERR-CONTRIBUTOR-ALREADY-EXISTS (err u203))
(define-constant ERR-INVALID-ROLE (err u204))
(define-constant ERR-INVALID-STATUS (err u205))
(define-constant ERR-CANNOT-REMOVE-SELF (err u206))
(define-constant ERR-CANNOT-MODIFY-OWNER (err u207))

;; ============================================
;; Constants - Roles
;; ============================================

(define-constant ROLE-OWNER "owner")
(define-constant ROLE-MAINTAINER "maintainer")
(define-constant ROLE-CONTRIBUTOR "contributor")

;; ============================================
;; Constants - Status
;; ============================================

(define-constant STATUS-ACTIVE "active")
(define-constant STATUS-REVOKED "revoked")

;; ============================================
;; Data Maps
;; ============================================

;; Maps project ID and contributor principal to their role and status
(define-map contributors
  { project-id: uint, principal: principal }
  {
    role: (string-ascii 32),
    joined-at: uint,
    status: (string-ascii 16)
  }
)

;; Tracks the count of active contributors per project
(define-map project-contributor-count
  { project-id: uint }
  { count: uint }
)

;; Tracks contributors by role for each project
(define-map project-role-count
  { project-id: uint, role: (string-ascii 32) }
  { count: uint }
)

;; ============================================
;; Private Functions
;; ============================================

;; Validates that a role is one of the allowed role types
;; @param role: Role string to validate
;; @returns: true if valid, false otherwise
(define-private (is-valid-role (role (string-ascii 32)))
  (or
    (is-eq role ROLE-OWNER)
    (is-eq role ROLE-MAINTAINER)
    (is-eq role ROLE-CONTRIBUTOR)
  )
)

;; Validates that a status is one of the allowed status types
;; @param status: Status string to validate
;; @returns: true if valid, false otherwise
(define-private (is-valid-status (status (string-ascii 16)))
  (or
    (is-eq status STATUS-ACTIVE)
    (is-eq status STATUS-REVOKED)
  )
)

;; Checks if a contributor exists for a project
;; @param project-id: Project ID
;; @param contributor: Contributor principal
;; @returns: true if exists, false otherwise
(define-private (contributor-exists (project-id uint) (contributor principal))
  (is-some (map-get? contributors { project-id: project-id, principal: contributor }))
)

;; Increments the contributor count for a project
;; @param project-id: Project ID to increment count for
(define-private (increment-contributor-count (project-id uint))
  (let
    (
      (current-count (default-to u0 (get count (map-get? project-contributor-count { project-id: project-id }))))
    )
    (map-set project-contributor-count
      { project-id: project-id }
      { count: (+ current-count u1) }
    )
  )
)

;; Decrements the contributor count for a project
;; @param project-id: Project ID to decrement count for
(define-private (decrement-contributor-count (project-id uint))
  (let
    (
      (current-count (default-to u0 (get count (map-get? project-contributor-count { project-id: project-id }))))
    )
    (if (> current-count u0)
      (map-set project-contributor-count
        { project-id: project-id }
        { count: (- current-count u1) }
      )
      false
    )
  )
)

;; Increments the role count for a specific role in a project
;; @param project-id: Project ID
;; @param role: Role type
(define-private (increment-role-count (project-id uint) (role (string-ascii 32)))
  (let
    (
      (current-count (default-to u0 (get count (map-get? project-role-count { project-id: project-id, role: role }))))
    )
    (map-set project-role-count
      { project-id: project-id, role: role }
      { count: (+ current-count u1) }
    )
  )
)

;; Decrements the role count for a specific role in a project
;; @param project-id: Project ID
;; @param role: Role type
(define-private (decrement-role-count (project-id uint) (role (string-ascii 32)))
  (let
    (
      (current-count (default-to u0 (get count (map-get? project-role-count { project-id: project-id, role: role }))))
    )
    (if (> current-count u0)
      (map-set project-role-count
        { project-id: project-id, role: role }
        { count: (- current-count u1) }
      )
      false
    )
  )
)

;; ============================================
;; Public Functions
;; ============================================

;; Adds a contributor to a project with specified role
;; Only the project owner can add contributors
;; @param project-id: ID of the project
;; @param contributor: Principal of the contributor to add
;; @param role: Role to assign (owner, maintainer, contributor)
;; @returns: (ok true) on success, error code on failure
(define-public (add-contributor
    (project-id uint)
    (contributor principal)
    (role (string-ascii 32))
  )
  (let
    (
      (caller tx-sender)
      (current-block burn-block-height)
    )
    ;; Validate role
    (asserts! (is-valid-role role) ERR-INVALID-ROLE)
    
    ;; Check if caller is the project owner using contract call
    (asserts! 
      (is-eq 
        (unwrap! (contract-call? .project-registry get-project-owner project-id) ERR-PROJECT-NOT-FOUND)
        caller
      )
      ERR-UNAUTHORIZED
    )
    
    ;; Check if contributor doesn't already exist
    (asserts! (not (contributor-exists project-id contributor)) ERR-CONTRIBUTOR-ALREADY-EXISTS)
    
    ;; Add contributor
    (map-set contributors
      { project-id: project-id, principal: contributor }
      {
        role: role,
        joined-at: current-block,
        status: STATUS-ACTIVE
      }
    )
    
    ;; Update counts
    (increment-contributor-count project-id)
    (increment-role-count project-id role)
    
    (ok true)
  )
)

;; Updates a contributor's role
;; Only the project owner can update roles
;; Cannot modify the owner's role
;; @param project-id: ID of the project
;; @param contributor: Principal of the contributor to update
;; @param new-role: New role to assign
;; @returns: (ok true) on success, error code on failure
(define-public (update-contributor-role
    (project-id uint)
    (contributor principal)
    (new-role (string-ascii 32))
  )
  (let
    (
      (caller tx-sender)
      (contributor-data (unwrap! 
        (map-get? contributors { project-id: project-id, principal: contributor })
        ERR-CONTRIBUTOR-NOT-FOUND
      ))
      (old-role (get role contributor-data))
    )
    ;; Validate new role
    (asserts! (is-valid-role new-role) ERR-INVALID-ROLE)
    
    ;; Check if caller is the project owner
    (asserts! 
      (is-eq 
        (unwrap! (contract-call? .project-registry get-project-owner project-id) ERR-PROJECT-NOT-FOUND)
        caller
      )
      ERR-UNAUTHORIZED
    )
    
    ;; Cannot modify owner role
    (asserts! (not (is-eq old-role ROLE-OWNER)) ERR-CANNOT-MODIFY-OWNER)
    
    ;; Update role
    (map-set contributors
      { project-id: project-id, principal: contributor }
      (merge contributor-data { role: new-role })
    )
    
    ;; Update role counts
    (decrement-role-count project-id old-role)
    (increment-role-count project-id new-role)
    
    (ok true)
  )
)

;; Revokes a contributor's access to a project
;; Only the project owner can revoke contributors
;; Cannot revoke the owner
;; @param project-id: ID of the project
;; @param contributor: Principal of the contributor to revoke
;; @returns: (ok true) on success, error code on failure
(define-public (revoke-contributor
    (project-id uint)
    (contributor principal)
  )
  (let
    (
      (caller tx-sender)
      (contributor-data (unwrap! 
        (map-get? contributors { project-id: project-id, principal: contributor })
        ERR-CONTRIBUTOR-NOT-FOUND
      ))
      (role (get role contributor-data))
    )
    ;; Check if caller is the project owner
    (asserts! 
      (is-eq 
        (unwrap! (contract-call? .project-registry get-project-owner project-id) ERR-PROJECT-NOT-FOUND)
        caller
      )
      ERR-UNAUTHORIZED
    )
    
    ;; Cannot revoke owner
    (asserts! (not (is-eq role ROLE-OWNER)) ERR-CANNOT-MODIFY-OWNER)
    
    ;; Cannot revoke if already revoked
    (asserts! (is-eq (get status contributor-data) STATUS-ACTIVE) ERR-INVALID-STATUS)
    
    ;; Update status to revoked
    (map-set contributors
      { project-id: project-id, principal: contributor }
      (merge contributor-data { status: STATUS-REVOKED })
    )
    
    ;; Update counts
    (decrement-contributor-count project-id)
    (decrement-role-count project-id role)
    
    (ok true)
  )
)

;; Reinstates a revoked contributor
;; Only the project owner can reinstate contributors
;; @param project-id: ID of the project
;; @param contributor: Principal of the contributor to reinstate
;; @returns: (ok true) on success, error code on failure
(define-public (reinstate-contributor
    (project-id uint)
    (contributor principal)
  )
  (let
    (
      (caller tx-sender)
      (contributor-data (unwrap! 
        (map-get? contributors { project-id: project-id, principal: contributor })
        ERR-CONTRIBUTOR-NOT-FOUND
      ))
      (role (get role contributor-data))
    )
    ;; Check if caller is the project owner
    (asserts! 
      (is-eq 
        (unwrap! (contract-call? .project-registry get-project-owner project-id) ERR-PROJECT-NOT-FOUND)
        caller
      )
      ERR-UNAUTHORIZED
    )
    
    ;; Can only reinstate if currently revoked
    (asserts! (is-eq (get status contributor-data) STATUS-REVOKED) ERR-INVALID-STATUS)
    
    ;; Update status to active
    (map-set contributors
      { project-id: project-id, principal: contributor }
      (merge contributor-data { status: STATUS-ACTIVE })
    )
    
    ;; Update counts
    (increment-contributor-count project-id)
    (increment-role-count project-id role)
    
    (ok true)
  )
)

;; Removes a contributor completely from a project
;; Only the project owner can remove contributors
;; Cannot remove the owner
;; @param project-id: ID of the project
;; @param contributor: Principal of the contributor to remove
;; @returns: (ok true) on success, error code on failure
(define-public (remove-contributor
    (project-id uint)
    (contributor principal)
  )
  (let
    (
      (caller tx-sender)
      (contributor-data (unwrap! 
        (map-get? contributors { project-id: project-id, principal: contributor })
        ERR-CONTRIBUTOR-NOT-FOUND
      ))
      (role (get role contributor-data))
      (status (get status contributor-data))
    )
    ;; Check if caller is the project owner
    (asserts! 
      (is-eq 
        (unwrap! (contract-call? .project-registry get-project-owner project-id) ERR-PROJECT-NOT-FOUND)
        caller
      )
      ERR-UNAUTHORIZED
    )
    
    ;; Cannot remove owner
    (asserts! (not (is-eq role ROLE-OWNER)) ERR-CANNOT-MODIFY-OWNER)
    
    ;; Cannot remove self
    (asserts! (not (is-eq contributor caller)) ERR-CANNOT-REMOVE-SELF)
    
    ;; Delete contributor
    (map-delete contributors { project-id: project-id, principal: contributor })
    
    ;; Update counts only if contributor was active
    (if (is-eq status STATUS-ACTIVE)
      (begin
        (decrement-contributor-count project-id)
        (decrement-role-count project-id role)
      )
      true
    )
    
    (ok true)
  )
)

;; ============================================
;; Read-Only Functions
;; ============================================

;; Retrieves contributor information for a specific project
;; @param project-id: ID of the project
;; @param contributor: Principal of the contributor
;; @returns: (some contributor-data) if found, none otherwise
(define-read-only (get-contributor (project-id uint) (contributor principal))
  (map-get? contributors { project-id: project-id, principal: contributor })
)

;; Gets the role of a contributor in a project
;; @param project-id: ID of the project
;; @param contributor: Principal of the contributor
;; @returns: (some role) if found, none otherwise
(define-read-only (get-contributor-role (project-id uint) (contributor principal))
  (get role (map-get? contributors { project-id: project-id, principal: contributor }))
)

;; Gets the status of a contributor in a project
;; @param project-id: ID of the project
;; @param contributor: Principal of the contributor
;; @returns: (some status) if found, none otherwise
(define-read-only (get-contributor-status (project-id uint) (contributor principal))
  (get status (map-get? contributors { project-id: project-id, principal: contributor }))
)

;; Checks if a contributor is active for a project
;; @param project-id: ID of the project
;; @param contributor: Principal to check
;; @returns: true if active, false otherwise
(define-read-only (is-active-contributor (project-id uint) (contributor principal))
  (match (map-get? contributors { project-id: project-id, principal: contributor })
    contributor-data (is-eq (get status contributor-data) STATUS-ACTIVE)
    false
  )
)

;; Checks if a contributor has a specific role
;; @param project-id: ID of the project
;; @param contributor: Principal to check
;; @param role: Role to check for
;; @returns: true if contributor has the role and is active, false otherwise
(define-read-only (has-role (project-id uint) (contributor principal) (role (string-ascii 32)))
  (match (map-get? contributors { project-id: project-id, principal: contributor })
    contributor-data 
      (and 
        (is-eq (get role contributor-data) role)
        (is-eq (get status contributor-data) STATUS-ACTIVE)
      )
    false
  )
)

;; Checks if a contributor can modify project data (owner or maintainer)
;; @param project-id: ID of the project
;; @param contributor: Principal to check
;; @returns: true if contributor can modify, false otherwise
(define-read-only (can-modify-project (project-id uint) (contributor principal))
  (match (map-get? contributors { project-id: project-id, principal: contributor })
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

;; Gets the total count of active contributors for a project
;; @param project-id: ID of the project
;; @returns: Number of active contributors
(define-read-only (get-contributor-count (project-id uint))
  (default-to u0 (get count (map-get? project-contributor-count { project-id: project-id })))
)

;; Gets the count of contributors with a specific role for a project
;; @param project-id: ID of the project
;; @param role: Role to count
;; @returns: Number of contributors with that role
(define-read-only (get-role-count (project-id uint) (role (string-ascii 32)))
  (default-to u0 (get count (map-get? project-role-count { project-id: project-id, role: role })))
)

