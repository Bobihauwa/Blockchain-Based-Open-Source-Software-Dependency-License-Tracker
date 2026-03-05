;; license-metadata-compliance.clar
;; Contract #4: License Metadata & Compliance
;; Tracks specific license types for projects/releases and flags compliance risks
;; among dependency chains (e.g., incompatible licenses, copyleft violations).

;; =====================
;; Constants & Errors
;; =====================

(define-constant CONTRACT-OWNER tx-sender)

(define-constant ERR-NOT-AUTHORIZED (err u400))
(define-constant ERR-PROJECT-NOT-FOUND (err u401))
(define-constant ERR-LICENSE-EXISTS (err u402))
(define-constant ERR-LICENSE-NOT-FOUND (err u403))
(define-constant ERR-INVALID-COMPLIANCE-STATUS (err u404))
(define-constant ERR-INVALID-LICENSE-TYPE (err u405))

;; Compliance status constants
(define-constant COMPLIANCE-OK "ok")
(define-constant COMPLIANCE-CONFLICT "conflict")
(define-constant COMPLIANCE-WARNING "warning")
(define-constant COMPLIANCE-UNCHECKED "unchecked")

;; =====================
;; Data Variables
;; =====================

(define-data-var next-license-id uint u1)

;; =====================
;; Data Maps
;; =====================

;; License records per project per release
(define-map licenses
  { project-id: uint, release-tag: (string-ascii 32) }
  {
    license-id: uint,
    license-type: (string-ascii 32),
    additional-terms: (string-ascii 128),
    compliance-status: (string-ascii 16),
    last-checked: uint,
    set-by: principal
  }
)

;; Known license types registry (for validation)
(define-map known-licenses
  { license-type: (string-ascii 32) }
  {
    is-copyleft: bool,
    is-permissive: bool
  }
)

;; Compatibility matrix: can license-a depend on license-b?
(define-map license-compatibility
  { license-a: (string-ascii 32), license-b: (string-ascii 32) }
  { compatible: bool }
)

;; =====================
;; Private Functions
;; =====================

;; Validate compliance status string
(define-private (is-valid-compliance-status (status (string-ascii 16)))
  (or
    (is-eq status COMPLIANCE-OK)
    (is-eq status COMPLIANCE-CONFLICT)
    (is-eq status COMPLIANCE-WARNING)
    (is-eq status COMPLIANCE-UNCHECKED)
  )
)

;; =====================
;; Read-Only Functions
;; =====================

;; Get license info for a project release
(define-read-only (get-license (project-id uint) (release-tag (string-ascii 32)))
  (map-get? licenses { project-id: project-id, release-tag: release-tag })
)

;; Get next license ID
(define-read-only (get-next-license-id)
  (var-get next-license-id)
)

;; Check if a license record exists for a project/release
(define-read-only (license-exists (project-id uint) (release-tag (string-ascii 32)))
  (is-some (map-get? licenses { project-id: project-id, release-tag: release-tag }))
)

;; Get known license metadata
(define-read-only (get-known-license (license-type (string-ascii 32)))
  (map-get? known-licenses { license-type: license-type })
)

;; Check license compatibility between two license types
(define-read-only (check-compatibility (license-a (string-ascii 32)) (license-b (string-ascii 32)))
  (map-get? license-compatibility { license-a: license-a, license-b: license-b })
)

;; Check compliance between two projects' licenses for a given release
(define-read-only (check-dependency-compliance
    (from-project-id uint)
    (from-release-tag (string-ascii 32))
    (to-project-id uint)
    (to-release-tag (string-ascii 32))
  )
  (let
    (
      (from-license (map-get? licenses { project-id: from-project-id, release-tag: from-release-tag }))
      (to-license (map-get? licenses { project-id: to-project-id, release-tag: to-release-tag }))
    )
    (match from-license
      fl (match to-license
        tl (match (map-get? license-compatibility
              { license-a: (get license-type fl), license-b: (get license-type tl) })
          compat (ok (get compatible compat))
          (ok true) ;; If no rule exists, assume compatible
        )
        (err u1) ;; to-license not found
      )
      (err u2) ;; from-license not found
    )
  )
)

;; =====================
;; Public Functions
;; =====================

;; Register a known license type (contract owner only)
(define-public (register-known-license
    (license-type (string-ascii 32))
    (is-copyleft bool)
    (is-permissive bool)
  )
  (begin
    ;; Only contract owner can register known licenses
    (asserts! (is-eq tx-sender CONTRACT-OWNER) ERR-NOT-AUTHORIZED)
    ;; Validate license type is not empty
    (asserts! (> (len license-type) u0) ERR-INVALID-LICENSE-TYPE)

    (map-set known-licenses
      { license-type: license-type }
      {
        is-copyleft: is-copyleft,
        is-permissive: is-permissive
      }
    )

    (ok true)
  )
)

;; Set license compatibility rule (contract owner only)
(define-public (set-compatibility-rule
    (license-a (string-ascii 32))
    (license-b (string-ascii 32))
    (compatible bool)
  )
  (begin
    ;; Only contract owner can set compatibility rules
    (asserts! (is-eq tx-sender CONTRACT-OWNER) ERR-NOT-AUTHORIZED)

    (map-set license-compatibility
      { license-a: license-a, license-b: license-b }
      { compatible: compatible }
    )

    (ok true)
  )
)

;; Set license metadata for a project release
(define-public (set-license
    (project-id uint)
    (release-tag (string-ascii 32))
    (license-type (string-ascii 32))
    (additional-terms (string-ascii 128))
  )
  (let
    (
      (lid (var-get next-license-id))
    )
    ;; Verify project exists
    (asserts!
      (contract-call? .project-registry project-exists project-id)
      ERR-PROJECT-NOT-FOUND
    )
    ;; Caller must be able to manage the project
    (asserts!
      (contract-call? .contributor-authority-registry can-manage-project project-id tx-sender)
      ERR-NOT-AUTHORIZED
    )
    ;; Validate license type is not empty
    (asserts! (> (len license-type) u0) ERR-INVALID-LICENSE-TYPE)
    ;; Must not already exist for this release
    (asserts!
      (not (license-exists project-id release-tag))
      ERR-LICENSE-EXISTS
    )

    ;; Set the license record
    (map-set licenses
      { project-id: project-id, release-tag: release-tag }
      {
        license-id: lid,
        license-type: license-type,
        additional-terms: additional-terms,
        compliance-status: COMPLIANCE-UNCHECKED,
        last-checked: burn-block-height,
        set-by: tx-sender
      }
    )

    ;; Increment license ID
    (var-set next-license-id (+ lid u1))

    (ok lid)
  )
)

;; Update compliance status for a license record
(define-public (update-compliance-status
    (project-id uint)
    (release-tag (string-ascii 32))
    (new-status (string-ascii 16))
  )
  (let
    (
      (license-record (unwrap! (map-get? licenses { project-id: project-id, release-tag: release-tag }) ERR-LICENSE-NOT-FOUND))
    )
    ;; Caller must be able to manage the project
    (asserts!
      (contract-call? .contributor-authority-registry can-manage-project project-id tx-sender)
      ERR-NOT-AUTHORIZED
    )
    ;; Validate compliance status
    (asserts! (is-valid-compliance-status new-status) ERR-INVALID-COMPLIANCE-STATUS)

    ;; Update
    (map-set licenses
      { project-id: project-id, release-tag: release-tag }
      (merge license-record {
        compliance-status: new-status,
        last-checked: burn-block-height
      })
    )

    (ok true)
  )
)

;; Update license type for a release (corrections/amendments)
(define-public (update-license-type
    (project-id uint)
    (release-tag (string-ascii 32))
    (new-license-type (string-ascii 32))
    (new-additional-terms (string-ascii 128))
  )
  (let
    (
      (license-record (unwrap! (map-get? licenses { project-id: project-id, release-tag: release-tag }) ERR-LICENSE-NOT-FOUND))
    )
    ;; Caller must be able to manage the project
    (asserts!
      (contract-call? .contributor-authority-registry can-manage-project project-id tx-sender)
      ERR-NOT-AUTHORIZED
    )
    ;; Validate license type
    (asserts! (> (len new-license-type) u0) ERR-INVALID-LICENSE-TYPE)

    ;; Update
    (map-set licenses
      { project-id: project-id, release-tag: release-tag }
      (merge license-record {
        license-type: new-license-type,
        additional-terms: new-additional-terms,
        compliance-status: COMPLIANCE-UNCHECKED,
        last-checked: burn-block-height
      })
    )

    (ok true)
  )
)
