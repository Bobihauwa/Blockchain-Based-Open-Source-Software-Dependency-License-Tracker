;; release-provenance-log.clar
;; Contract #5: Release & Provenance Log
;; Records releases, forks, and provenance changes for software projects.
;; Each release is cryptographically linked to parent(s) with hash and metadata.

;; =====================
;; Constants & Errors
;; =====================

(define-constant CONTRACT-OWNER tx-sender)

(define-constant ERR-NOT-AUTHORIZED (err u500))
(define-constant ERR-PROJECT-NOT-FOUND (err u501))
(define-constant ERR-RELEASE-NOT-FOUND (err u502))
(define-constant ERR-INVALID-RELEASE-TAG (err u503))
(define-constant ERR-RELEASE-TAG-EXISTS (err u504))
(define-constant ERR-PARENT-NOT-FOUND (err u505))
(define-constant ERR-INVALID-HASH (err u506))

;; =====================
;; Data Variables
;; =====================

(define-data-var next-release-id uint u1)

;; =====================
;; Data Maps
;; =====================

;; Primary release registry
(define-map releases
  { release-id: uint }
  {
    project-id: uint,
    release-tag: (string-ascii 32),
    release-hash: (buff 32),
    parent-release-id: uint,
    issuer: principal,
    timestamp: uint,
    release-notes: (string-ascii 256)
  }
)

;; Lookup release ID by project + tag (enforce unique tags per project)
(define-map release-by-project-tag
  { project-id: uint, release-tag: (string-ascii 32) }
  { release-id: uint }
)

;; Track release count per project
(define-map project-release-count
  { project-id: uint }
  { count: uint }
)

;; Track the latest release per project
(define-map project-latest-release
  { project-id: uint }
  { release-id: uint }
)

;; =====================
;; Read-Only Functions
;; =====================

;; Get a release by ID
(define-read-only (get-release (release-id uint))
  (map-get? releases { release-id: release-id })
)

;; Get the next release ID
(define-read-only (get-next-release-id)
  (var-get next-release-id)
)

;; Get release ID by project and tag
(define-read-only (get-release-by-tag (project-id uint) (release-tag (string-ascii 32)))
  (map-get? release-by-project-tag { project-id: project-id, release-tag: release-tag })
)

;; Check if a release exists
(define-read-only (release-exists (release-id uint))
  (is-some (map-get? releases { release-id: release-id }))
)

;; Get release count for a project
(define-read-only (get-release-count (project-id uint))
  (default-to { count: u0 }
    (map-get? project-release-count { project-id: project-id })
  )
)

;; Get the latest release for a project
(define-read-only (get-latest-release (project-id uint))
  (match (map-get? project-latest-release { project-id: project-id })
    latest (map-get? releases { release-id: (get release-id latest) })
    none
  )
)

;; Verify provenance: check if a release chain traces back to an ancestor
(define-read-only (get-parent-release (release-id uint))
  (match (map-get? releases { release-id: release-id })
    release
      (if (is-eq (get parent-release-id release) u0)
        none
        (map-get? releases { release-id: (get parent-release-id release) })
      )
    none
  )
)

;; =====================
;; Public Functions
;; =====================

;; Publish a new release
(define-public (publish-release
    (project-id uint)
    (release-tag (string-ascii 32))
    (release-hash (buff 32))
    (parent-release-id uint)
    (release-notes (string-ascii 256))
  )
  (let
    (
      (rid (var-get next-release-id))
      (current-count (get count (get-release-count project-id)))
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
    ;; Validate release tag is not empty
    (asserts! (> (len release-tag) u0) ERR-INVALID-RELEASE-TAG)
    ;; Ensure release tag is unique for this project
    (asserts!
      (is-none (map-get? release-by-project-tag { project-id: project-id, release-tag: release-tag }))
      ERR-RELEASE-TAG-EXISTS
    )
    ;; If parent-release-id is non-zero, verify it exists
    (asserts!
      (or
        (is-eq parent-release-id u0)
        (release-exists parent-release-id)
      )
      ERR-PARENT-NOT-FOUND
    )

    ;; Insert the release
    (map-set releases
      { release-id: rid }
      {
        project-id: project-id,
        release-tag: release-tag,
        release-hash: release-hash,
        parent-release-id: parent-release-id,
        issuer: tx-sender,
        timestamp: burn-block-height,
        release-notes: release-notes
      }
    )

    ;; Set tag lookup
    (map-set release-by-project-tag
      { project-id: project-id, release-tag: release-tag }
      { release-id: rid }
    )

    ;; Update release count
    (map-set project-release-count
      { project-id: project-id }
      { count: (+ current-count u1) }
    )

    ;; Set as latest release
    (map-set project-latest-release
      { project-id: project-id }
      { release-id: rid }
    )

    ;; Increment release ID
    (var-set next-release-id (+ rid u1))

    (ok rid)
  )
)

;; Update release notes (only the original issuer or project manager)
(define-public (update-release-notes
    (release-id uint)
    (new-notes (string-ascii 256))
  )
  (let
    (
      (release (unwrap! (map-get? releases { release-id: release-id }) ERR-RELEASE-NOT-FOUND))
    )
    ;; Only the issuer or project manager can update notes
    (asserts!
      (or
        (is-eq tx-sender (get issuer release))
        (contract-call? .contributor-authority-registry can-manage-project (get project-id release) tx-sender)
      )
      ERR-NOT-AUTHORIZED
    )

    ;; Update notes (hash and provenance chain remain immutable)
    (map-set releases
      { release-id: release-id }
      (merge release { release-notes: new-notes })
    )

    (ok true)
  )
)
