; Integer counters model schema fields after type validation.
(declare-const checked Int)
(declare-const mismatches Int)
(declare-const verified Bool)
(declare-const witnessLength Int)
(define-fun reject () Bool
  (or (not verified) (distinct mismatches 0) (< checked 1) (<= witnessLength 0)))
(assert (not reject))
(check-sat)
; Acceptance implies nonempty evidence and every checked item matched.
(assert (not (and verified (> witnessLength 0) (> checked 0)
                  (= (- checked mismatches) checked))))
(check-sat)
