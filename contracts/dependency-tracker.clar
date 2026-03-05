;; dependency-tracker.clar
;; Contract #3: Dependency Tracker
;; Stores the directed acyclic graph of dependency relationships between
;; registered projects. Supports direct and transitive dependency tracking.

;; =====================
;; Constants & Errors
;; =====================

(define-constant CONTRACT-OWNER tx-sender)

(define-constant ERR-NOT-AUTHORIZED (err u300))
(define-constant ERR-PROJECT-NOT-FOUND (err u301))
(define-constant ERR-DEPENDENCY-EXISTS (err u302))
(define-constant ERR-DEPENDENCY-NOT-FOUND (err u303))
(define-constant ERR-SELF-DEPENDENCY (err u304))
(define-constant ERR-INVALID-RELATION-TYPE (err u305))
(define-constant ERR-DEPENDENCY-INACTIVE (err u306))

;; Relation type constants
(define-constant RELATION-DIRECT "direct")
(define-constant RELATION-TRANSITIVE "transitive")
(define-constant RELATION-DEV "dev")
(define-constant RELATION-OPTIONAL "optional")

;; =====================
;; Data Variables
;; =====================

(define-data-var next-dependency-id uint u1)

;; =====================
;; Data Maps
;; =====================

;; Dependency edges (from-project depends on to-project)
(define-map dependencies
  { from-project-id: uint, to-project-id: uint }
  {
    dependency-id: uint,
    added-by: principal,
    added-at: uint,
    release-tag: (string-ascii 32),
    relation-type: (string-ascii 16),
    is-active: bool
  }
)

;; Dependency lookup by ID
(define-map dependency-by-id
  { dependency-id: uint }
  {
    from-project-id: uint,
    to-project-id: uint
  }
)

;; Track dependency count per project (outgoing)
(define-map project-dependency-count
  { project-id: uint }
  { count: uint }
)

;; Track dependent count per project (incoming — who depends on me)
(define-map project-dependent-count
  { project-id: uint }
  { count: uint }
)

;; =====================
;; Private Functions
;; =====================

;; Validate relation type
(define-private (is-valid-relation-type (relation-type (string-ascii 16)))
  (or
    (is-eq relation-type RELATION-DIRECT)
    (is-eq relation-type RELATION-TRANSITIVE)
    (is-eq relation-type RELATION-DEV)
    (is-eq relation-type RELATION-OPTIONAL)
  )
)

;; =====================
;; Read-Only Functions
;; =====================

;; Get a dependency edge
(define-read-only (get-dependency (from-project-id uint) (to-project-id uint))
  (map-get? dependencies { from-project-id: from-project-id, to-project-id: to-project-id })
)

;; Get dependency by ID
(define-read-only (get-dependency-by-id (dependency-id uint))
  (map-get? dependency-by-id { dependency-id: dependency-id })
)

;; Get next dependency ID
(define-read-only (get-next-dependency-id)
  (var-get next-dependency-id)
)

;; Check if dependency exists and is active
(define-read-only (dependency-exists (from-project-id uint) (to-project-id uint))
  (match (map-get? dependencies { from-project-id: from-project-id, to-project-id: to-project-id })
    dep (get is-active dep)
    false
  )
)

;; Get outgoing dependency count
(define-read-only (get-dependency-count (project-id uint))
  (default-to { count: u0 }
    (map-get? project-dependency-count { project-id: project-id })
  )
)

;; Get incoming dependent count
(define-read-only (get-dependent-count (project-id uint))
  (default-to { count: u0 }
    (map-get? project-dependent-count { project-id: project-id })
  )
)

;; =====================
;; Public Functions
;; =====================

;; Add a dependency relationship
(define-public (add-dependency
    (from-project-id uint)
    (to-project-id uint)
    (release-tag (string-ascii 32))
    (relation-type (string-ascii 16))
  )
  (let
    (
      (dep-id (var-get next-dependency-id))
      (current-dep-count (get count (get-dependency-count from-project-id)))
      (current-dependent-count (get count (get-dependent-count to-project-id)))
    )
    ;; Cannot depend on self
    (asserts! (not (is-eq from-project-id to-project-id)) ERR-SELF-DEPENDENCY)
    ;; Both projects must exist
    (asserts!
      (contract-call? .project-registry project-exists from-project-id)
      ERR-PROJECT-NOT-FOUND
    )
    (asserts!
      (contract-call? .project-registry project-exists to-project-id)
      ERR-PROJECT-NOT-FOUND
    )
    ;; Caller must be able to manage the source project
    (asserts!
      (contract-call? .contributor-authority-registry can-manage-project from-project-id tx-sender)
      ERR-NOT-AUTHORIZED
    )
    ;; Validate relation type
    (asserts! (is-valid-relation-type relation-type) ERR-INVALID-RELATION-TYPE)
    ;; Dependency must not already exist
    (asserts!
      (is-none (map-get? dependencies { from-project-id: from-project-id, to-project-id: to-project-id }))
      ERR-DEPENDENCY-EXISTS
    )

    ;; Insert the dependency
    (map-set dependencies
      { from-project-id: from-project-id, to-project-id: to-project-id }
      {
        dependency-id: dep-id,
        added-by: tx-sender,
        added-at: burn-block-height,
        release-tag: release-tag,
        relation-type: relation-type,
        is-active: true
      }
    )

    ;; Insert reverse lookup
    (map-set dependency-by-id
      { dependency-id: dep-id }
      {
        from-project-id: from-project-id,
        to-project-id: to-project-id
      }
    )

    ;; Update counts
    (map-set project-dependency-count
      { project-id: from-project-id }
      { count: (+ current-dep-count u1) }
    )
    (map-set project-dependent-count
      { project-id: to-project-id }
      { count: (+ current-dependent-count u1) }
    )

    ;; Increment ID
    (var-set next-dependency-id (+ dep-id u1))

    (ok dep-id)
  )
)

;; Update the release tag on an existing dependency
(define-public (update-dependency-release
    (from-project-id uint)
    (to-project-id uint)
    (new-release-tag (string-ascii 32))
  )
  (let
    (
      (dep (unwrap! (map-get? dependencies { from-project-id: from-project-id, to-project-id: to-project-id }) ERR-DEPENDENCY-NOT-FOUND))
    )
    ;; Must be active
    (asserts! (get is-active dep) ERR-DEPENDENCY-INACTIVE)
    ;; Caller must be able to manage the source project
    (asserts!
      (contract-call? .contributor-authority-registry can-manage-project from-project-id tx-sender)
      ERR-NOT-AUTHORIZED
    )

    ;; Update release tag
    (map-set dependencies
      { from-project-id: from-project-id, to-project-id: to-project-id }
      (merge dep { release-tag: new-release-tag })
    )

    (ok true)
  )
)

;; Remove (deactivate) a dependency
(define-public (remove-dependency
    (from-project-id uint)
    (to-project-id uint)
  )
  (let
    (
      (dep (unwrap! (map-get? dependencies { from-project-id: from-project-id, to-project-id: to-project-id }) ERR-DEPENDENCY-NOT-FOUND))
    )
    ;; Must be active
    (asserts! (get is-active dep) ERR-DEPENDENCY-INACTIVE)
    ;; Caller must be able to manage the source project
    (asserts!
      (contract-call? .contributor-authority-registry can-manage-project from-project-id tx-sender)
      ERR-NOT-AUTHORIZED
    )

    ;; Deactivate the dependency
    (map-set dependencies
      { from-project-id: from-project-id, to-project-id: to-project-id }
      (merge dep { is-active: false })
    )

    (ok true)
  )
)
