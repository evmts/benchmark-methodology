import BenchmarkMethodologyFormal.Rational

namespace BenchmarkMethodologyFormal
open Q

/-! ## Section 1: Exact Linear Interpolation (`lerp`) -/

/-- Exact Type-7 linear interpolation `x + t * (y - x)`. -/
def lerp (x y t : Q) : Q :=
  x + t * (y - x)

theorem lerp_zero (x y : Q) : lerp x y zero ≈ x := by
  unfold lerp
  exact eqv_trans (eqv_add (eqv_refl x) (zero_mul (y - x))) (add_zero x)

theorem lerp_one (x y : Q) : lerp x y one ≈ y := by
  unfold lerp
  exact eqv_trans (eqv_add (eqv_refl x) (one_mul (y - x))) (add_sub_cancel x y)

theorem lerp_mono_t {x y t1 t2 : Q} (hxy : x ≤q y) (ht : t1 ≤q t2) :
    lerp x y t1 ≤q lerp x y t2 := by
  unfold lerp
  exact add_le_add (le_refl x) (mul_le_mul_right (nonNeg_sub hxy) ht)

theorem lerp_ge_left {x y t : Q} (hxy : x ≤q y) (ht0 : zero ≤q t) :
    x ≤q lerp x y t :=
  le_of_eqv_left (lerp_zero x y) (lerp_mono_t hxy ht0)

theorem lerp_le_right {x y t : Q} (hxy : x ≤q y) (ht1 : t ≤q one) :
    lerp x y t ≤q y :=
  le_of_eqv_right (lerp_one x y) (lerp_mono_t hxy ht1)

theorem lerp_bounds {x y t : Q} (hxy : x ≤q y) (ht0 : zero ≤q t) (ht1 : t ≤q one) :
    x ≤q lerp x y t ∧ lerp x y t ≤q y :=
  ⟨lerp_ge_left hxy ht0, lerp_le_right hxy ht1⟩

/-- Exact affine equivariance of linear interpolation:
`lerp (a*x + b) (a*y + b) t ≈ a * lerp x y t + b` for ALL `a, b, x, y, t : Q`. -/
theorem lerp_affine (a b x y t : Q) :
    lerp (a * x + b) (a * y + b) t ≈ a * lerp x y t + b := by
  unfold lerp eqv
  change (((a.num * x.num * (b.den : Int) + b.num * ((a.den * x.den : Nat) : Int)) *
      ((t.den * (((a.den * y.den) * b.den) * ((a.den * x.den) * b.den)) : Nat) : Int) +
    (t.num * ((a.num * y.num * (b.den : Int) + b.num * ((a.den * y.den : Nat) : Int)) *
        (((a.den * x.den) * b.den : Nat) : Int) +
      (-(a.num * x.num * (b.den : Int) + b.num * ((a.den * x.den : Nat) : Int))) *
        (((a.den * y.den) * b.den : Nat) : Int))) *
      (((a.den * x.den) * b.den : Nat) : Int)) *
    (((a.den * (x.den * (t.den * (y.den * x.den)))) * b.den : Nat) : Int)) =
  ((a.num * (x.num * ((t.den * (y.den * x.den) : Nat) : Int) +
      t.num * (y.num * (x.den : Int) + (-x.num) * (y.den : Int)) * (x.den : Int)) * (b.den : Int) +
    b.num * ((a.den * (x.den * (t.den * (y.den * x.den))) : Nat) : Int)) *
    ((((a.den * x.den) * b.den) * (t.den * (((a.den * y.den) * b.den) * ((a.den * x.den) * b.den))) : Nat) : Int))
  simp only [Int.natCast_mul]
  grind

/-! ## Section 2: Sorted Lists & Exact R-7 Quantiles -/

/-- Pairwise non-decreasing order on a list of rationals. -/
def SortedQ (xs : List Q) : Prop :=
  List.Pairwise Q.le xs

theorem sortedQ_getElem_le {xs : List Q} (hs : SortedQ xs) {i j : Nat}
    (hi : i < xs.length) (hj : j < xs.length) (hij : i ≤ j) :
    xs[i] ≤q xs[j] := by
  cases Nat.eq_or_lt_of_le hij with
  | inl heq =>
    subst heq
    exact le_refl _
  | inr hlt =>
    exact List.pairwise_iff_getElem.mp hs i j hi hj hlt

theorem sortedQ_map_affine {xs : List Q} (hs : SortedQ xs) {a : Q} (ha : NonNeg a) (b : Q) :
    SortedQ (xs.map (fun x => a * x + b)) := by
  unfold SortedQ at *
  rw [List.pairwise_map]
  exact hs.imp (fun hxy => add_le_add (mul_le_mul_left ha hxy) (le_refl b))

/-- Minimum element of a non-empty sorted list. -/
def minQ (xs : List Q) (h_ne : xs ≠ []) : Q :=
  xs[0]'(Nat.pos_of_ne_zero (by intro h; exact h_ne (List.eq_nil_of_length_eq_zero h)))

/-- Maximum element of a non-empty sorted list. -/
def maxQ (xs : List Q) (h_ne : xs ≠ []) : Q :=
  xs[xs.length - 1]'(by
    have hpos : 0 < xs.length := Nat.pos_of_ne_zero (by intro h; exact h_ne (List.eq_nil_of_length_eq_zero h))
    omega)

/-- Lower interpolation index `⌊q * (n - 1)⌋` for `q ∈ [0, 1]`. -/
def quantileLo (len : Nat) (q : Q) : Nat :=
  (q.num.toNat * (len - 1)) / q.den

/-- Fractional remainder `((q.num * (n - 1)) mod q.den)`. -/
def quantileRem (len : Nat) (q : Q) : Nat :=
  (q.num.toNat * (len - 1)) % q.den

/-- Upper interpolation index `⌈q * (n - 1)⌉` for `q ∈ [0, 1]`. -/
def quantileHi (len : Nat) (q : Q) : Nat :=
  if quantileRem len q = 0 then quantileLo len q else quantileLo len q + 1

/-- Fractional interpolation weight `pos - ⌊pos⌋ ∈ [0, 1)`. -/
def quantileWeight (len : Nat) (q : Q) : Q :=
  ⟨(quantileRem len q : Int), q.den, q.den_pos⟩

theorem quantileLo_lt_len {len : Nat} (hlen : 0 < len) {q : Q} (hq1 : q ≤q one) :
    quantileLo len q < len := by
  unfold quantileLo
  have hle : q.num ≤ (q.den : Int) := (le_one_iff q).mp hq1
  have hnat : q.num.toNat ≤ q.den := by omega
  have hmul : q.num.toNat * (len - 1) ≤ q.den * (len - 1) := Nat.mul_le_mul_right _ hnat
  have hdiv : (q.num.toNat * (len - 1)) / q.den ≤ len - 1 := by
    calc
      (q.num.toNat * (len - 1)) / q.den ≤ (q.den * (len - 1)) / q.den := Nat.div_le_div_right hmul
      _ = len - 1 := Nat.mul_div_cancel_left (len - 1) q.den_pos
  omega

theorem quantileHi_lt_len {len : Nat} (hlen : 0 < len) {q : Q} (hq1 : q ≤q one) :
    quantileHi len q < len := by
  unfold quantileHi
  split
  · exact quantileLo_lt_len hlen hq1
  · rename_i hrem
    unfold quantileLo quantileRem at *
    have hle : q.num ≤ (q.den : Int) := (le_one_iff q).mp hq1
    have hnat : q.num.toNat ≤ q.den := by omega
    have hmul : q.num.toNat * (len - 1) ≤ q.den * (len - 1) := Nat.mul_le_mul_right _ hnat
    have hlt_mul : (q.num.toNat * (len - 1)) / q.den * q.den < q.num.toNat * (len - 1) := by
      have hdivmod := Nat.div_add_mod (q.num.toNat * (len - 1)) q.den
      rw [Nat.mul_comm] at hdivmod
      omega
    have hlt : (q.num.toNat * (len - 1)) / q.den * q.den < (len - 1) * q.den := by
      rw [Nat.mul_comm q.den (len - 1)] at hmul
      exact Nat.lt_of_lt_of_le hlt_mul hmul
    have hlo_lt : (q.num.toNat * (len - 1)) / q.den < len - 1 :=
      Nat.lt_of_mul_lt_mul_right hlt
    omega

theorem quantileLo_le_hi (len : Nat) (q : Q) : quantileLo len q ≤ quantileHi len q := by
  unfold quantileHi
  split <;> omega

theorem quantileWeight_nonNeg (len : Nat) (q : Q) : zero ≤q quantileWeight len q := by
  unfold quantileWeight le zero ofInt
  simp

theorem quantileWeight_le_one (len : Nat) (q : Q) : quantileWeight len q ≤q one := by
  unfold quantileWeight le one ofInt quantileRem
  have hmod : (q.num.toNat * (len - 1)) % q.den < q.den := Nat.mod_lt _ q.den_pos
  change (((q.num.toNat * (len - 1)) % q.den : Nat) : Int) * 1 ≤ 1 * (q.den : Int)
  rw [Int.mul_one, Int.one_mul]
  exact Int.ofNat_le.mpr (Nat.le_of_lt hmod)

/-- Exact R-7 quantile (`percentileFromSorted` in `src/stats.ts`) on a non-empty sorted list. -/
def quantile (xs : List Q) (h_ne : xs ≠ []) (q : Q) (hq1 : q ≤q one) : Q :=
  have hlen : 0 < xs.length := Nat.pos_of_ne_zero (by intro h; exact h_ne (List.eq_nil_of_length_eq_zero h))
  let lo := quantileLo xs.length q
  let hi := quantileHi xs.length q
  lerp (xs[lo]'(quantileLo_lt_len hlen hq1)) (xs[hi]'(quantileHi_lt_len hlen hq1)) (quantileWeight xs.length q)

/-- Canonical benchmark quantile constants (`0`, `0.25`, `0.50`, `0.75`, `0.95`, `0.99`, `1`). -/
def half : Q := ⟨1, 2, by omega⟩
def quarter : Q := ⟨1, 4, by omega⟩
def threeQuarters : Q := ⟨3, 4, by omega⟩
def p95Q : Q := ⟨95, 100, by omega⟩
def p99Q : Q := ⟨99, 100, by omega⟩

theorem half_le_one : half ≤q one := by unfold half one ofInt le; decide
theorem quarter_le_one : quarter ≤q one := by unfold quarter one ofInt le; decide
theorem threeQuarters_le_one : threeQuarters ≤q one := by unfold threeQuarters one ofInt le; decide
theorem p95Q_le_one : p95Q ≤q one := by unfold p95Q one ofInt le; decide
theorem p99Q_le_one : p99Q ≤q one := by unfold p99Q one ofInt le; decide
theorem zero_le_one : zero ≤q one := by unfold zero one ofInt le; decide

def median (xs : List Q) (h_ne : xs ≠ []) : Q :=
  quantile xs h_ne half half_le_one

def iqr (xs : List Q) (h_ne : xs ≠ []) : Q :=
  quantile xs h_ne threeQuarters threeQuarters_le_one - quantile xs h_ne quarter quarter_le_one

/-- Exact lower endpoint: `quantile xs 0 ≈ min(xs)`. -/
theorem quantile_zero (xs : List Q) (h_ne : xs ≠ []) :
    quantile xs h_ne zero zero_le_one ≈ minQ xs h_ne := by
  unfold quantile minQ
  have hlo : quantileLo xs.length zero = 0 := by
    unfold quantileLo zero ofInt; simp
  have hw : quantileWeight xs.length zero = zero := by
    unfold quantileWeight zero ofInt; simp [quantileRem]
  have hlen : 0 < xs.length := Nat.pos_of_ne_zero (by intro h; exact h_ne (List.eq_nil_of_length_eq_zero h))
  change lerp (xs[quantileLo xs.length zero]'(quantileLo_lt_len hlen zero_le_one))
      (xs[quantileHi xs.length zero]'(quantileHi_lt_len hlen zero_le_one))
      (quantileWeight xs.length zero) ≈ xs[0]'hlen
  rw [hw]
  have h0 : xs[quantileLo xs.length zero]'(quantileLo_lt_len hlen zero_le_one) = xs[0]'hlen := by simp [hlo]
  rw [h0]
  exact lerp_zero _ _

/-- Exact upper endpoint: `quantile xs 1 ≈ max(xs)`. -/
theorem quantile_one (xs : List Q) (h_ne : xs ≠ []) :
    quantile xs h_ne one (le_refl one) ≈ maxQ xs h_ne := by
  unfold quantile maxQ
  have h1 : (1 : Int).toNat = 1 := rfl
  have hlo : quantileLo xs.length one = xs.length - 1 := by
    unfold quantileLo one ofInt; simp [h1]
  have hw : quantileWeight xs.length one = zero := by
    unfold quantileWeight quantileRem one zero ofInt; simp [h1]
  have hlen : 0 < xs.length := Nat.pos_of_ne_zero (by intro h; exact h_ne (List.eq_nil_of_length_eq_zero h))
  have hlast : xs.length - 1 < xs.length := by omega
  change lerp (xs[quantileLo xs.length one]'(quantileLo_lt_len hlen (le_refl one)))
      (xs[quantileHi xs.length one]'(quantileHi_lt_len hlen (le_refl one)))
      (quantileWeight xs.length one) ≈ xs[xs.length - 1]'hlast
  rw [hw]
  have hm : xs[quantileLo xs.length one]'(quantileLo_lt_len hlen (le_refl one)) = xs[xs.length - 1]'hlast := by
    simp [hlo]
  rw [hm]
  exact lerp_zero _ _

/-- **Theorem 1 (Quantile Monotonicity)**:
For any sorted non-empty sample list `xs` and any quantiles `0 ≤ q₁ ≤ q₂ ≤ 1`,
`quantile xs q₁ ≤ quantile xs q₂`. -/
theorem quantile_monotonicity {xs : List Q} (h_ne : xs ≠ []) (hs : SortedQ xs)
    {q1 q2 : Q} (hq1_0 : zero ≤q q1) (hq12 : q1 ≤q q2) (hq2_1 : q2 ≤q one) :
    quantile xs h_ne q1 (le_trans hq12 hq2_1) ≤q quantile xs h_ne q2 hq2_1 := by
  have hlen : 0 < xs.length := Nat.pos_of_ne_zero (by intro h; exact h_ne (List.eq_nil_of_length_eq_zero h))
  have hq1_1 : q1 ≤q one := le_trans hq12 hq2_1
  have hq2_0 : zero ≤q q2 := le_trans hq1_0 hq12
  have hn1 : 0 ≤ q1.num := (nonNeg_iff q1).mpr hq1_0
  have hn2 : 0 ≤ q2.num := (nonNeg_iff q2).mpr hq2_0
  have hq1_toNat : (q1.num.toNat : Int) = q1.num := Int.toNat_of_nonneg hn1
  have hq2_toNat : (q2.num.toNat : Int) = q2.num := Int.toNat_of_nonneg hn2
  have hcross_nat : q1.num.toNat * q2.den ≤ q2.num.toNat * q1.den := by
    unfold le at hq12
    have hcast : ((q1.num.toNat * q2.den : Nat) : Int) ≤ ((q2.num.toNat * q1.den : Nat) : Int) := by
      simp only [Int.natCast_mul, hq1_toNat, hq2_toNat]
      exact hq12
    exact Int.ofNat_le.mp hcast
  let m := xs.length - 1
  let lo1 := quantileLo xs.length q1
  let hi1 := quantileHi xs.length q1
  let lo2 := quantileLo xs.length q2
  let hi2 := quantileHi xs.length q2
  have hlo1_lt : lo1 < xs.length := quantileLo_lt_len hlen hq1_1
  have hhi1_lt : hi1 < xs.length := quantileHi_lt_len hlen hq1_1
  have hlo2_lt : lo2 < xs.length := quantileLo_lt_len hlen hq2_1
  have hhi2_lt : hi2 < xs.length := quantileHi_lt_len hlen hq2_1
  have hpos_le : (q1.num.toNat * m) * q2.den ≤ (q2.num.toNat * m) * q1.den := by
    have l : (q1.num.toNat * m) * q2.den = (q1.num.toNat * q2.den) * m := by grind
    have r : (q2.num.toNat * m) * q1.den = (q2.num.toNat * q1.den) * m := by grind
    rw [l, r]
    exact Nat.mul_le_mul_right m hcross_nat
  have hlo_le : lo1 ≤ lo2 := by
    have hd1 : lo1 * q1.den ≤ q1.num.toNat * m := by
      have hdm := Nat.div_add_mod (q1.num.toNat * m) q1.den
      change ((q1.num.toNat * m) / q1.den) * q1.den ≤ q1.num.toNat * m
      rw [Nat.mul_comm] at hdm
      omega
    have hd2 : q2.num.toNat * m < (lo2 + 1) * q2.den := by
      have hdm := Nat.div_add_mod (q2.num.toNat * m) q2.den
      have hmod := Nat.mod_lt (q2.num.toNat * m) q2.den_pos
      change q2.num.toNat * m < ((q2.num.toNat * m) / q2.den + 1) * q2.den
      rw [Nat.add_mul, Nat.one_mul, Nat.mul_comm q2.den] at *
      omega
    have hmul1 : lo1 * (q1.den * q2.den) ≤ (q1.num.toNat * m) * q2.den := by
      rw [← Nat.mul_assoc]
      exact Nat.mul_le_mul_right _ hd1
    have hmul2 : (q2.num.toNat * m) * q1.den < (lo2 + 1) * (q1.den * q2.den) := by
      have h := Nat.mul_lt_mul_of_pos_right hd2 q1.den_pos
      have r : ((lo2 + 1) * q2.den) * q1.den = (lo2 + 1) * (q1.den * q2.den) := by grind
      rw [← r]; exact h
    have hstrict : lo1 * (q1.den * q2.den) < (lo2 + 1) * (q1.den * q2.den) :=
      Nat.lt_of_le_of_lt (Nat.le_trans hmul1 hpos_le) hmul2
    have hlt := Nat.lt_of_mul_lt_mul_right hstrict
    omega
  unfold quantile
  cases Nat.eq_or_lt_of_le hlo_le with
  | inr hlo_lt =>
    have hhi1_le_lo2 : hi1 ≤ lo2 := by
      have : hi1 ≤ lo1 + 1 := by
        dsimp only [hi1, lo1, quantileHi]
        split <;> omega
      omega
    have h1 : lerp (xs[lo1]'hlo1_lt) (xs[hi1]'hhi1_lt) (quantileWeight xs.length q1) ≤q xs[hi1]'hhi1_lt :=
      lerp_le_right (sortedQ_getElem_le hs hlo1_lt hhi1_lt (quantileLo_le_hi xs.length q1))
        (quantileWeight_le_one xs.length q1)
    have h2 : xs[hi1]'hhi1_lt ≤q xs[lo2]'hlo2_lt :=
      sortedQ_getElem_le hs hhi1_lt hlo2_lt hhi1_le_lo2
    have h3 : xs[lo2]'hlo2_lt ≤q lerp (xs[lo2]'hlo2_lt) (xs[hi2]'hhi2_lt) (quantileWeight xs.length q2) :=
      lerp_ge_left (sortedQ_getElem_le hs hlo2_lt hhi2_lt (quantileLo_le_hi xs.length q2))
        (quantileWeight_nonNeg xs.length q2)
    exact le_trans h1 (le_trans h2 h3)
  | inl hlo_eq =>
    have hw_le : quantileWeight xs.length q1 ≤q quantileWeight xs.length q2 := by
      unfold quantileWeight le quantileRem
      have hdm1 := Nat.div_add_mod (q1.num.toNat * m) q1.den
      have hdm2 := Nat.div_add_mod (q2.num.toNat * m) q2.den
      change ((q1.num.toNat * m % q1.den : Nat) : Int) * (q2.den : Int) ≤
        ((q2.num.toNat * m % q2.den : Nat) : Int) * (q1.den : Int)
      have hnat_w : (q1.num.toNat * m % q1.den) * q2.den ≤ (q2.num.toNat * m % q2.den) * q1.den := by
        have hdiv_eq : (q1.num.toNat * m) / q1.den = (q2.num.toNat * m) / q2.den := hlo_eq
        let k := (q1.num.toNat * m) / q1.den
        have h1' : q1.num.toNat * m = q1.den * k + (q1.num.toNat * m) % q1.den := hdm1.symm
        have h2' : q2.num.toNat * m = q2.den * k + (q2.num.toNat * m) % q2.den := by
          have : q2.den * ((q2.num.toNat * m) / q2.den) + (q2.num.toNat * m) % q2.den = q2.num.toNat * m := hdm2
          rw [← hdiv_eq] at this
          exact this.symm
        rw [h1', h2', Nat.add_mul, Nat.add_mul] at hpos_le
        have hsame : q1.den * k * q2.den = q2.den * k * q1.den := by grind
        rw [hsame] at hpos_le
        exact Nat.le_of_add_le_add_left hpos_le
      have hcast := Int.ofNat_le.mpr hnat_w
      simp only [Int.natCast_mul] at hcast
      exact hcast
    by_cases hr1 : quantileRem xs.length q1 = 0
    · have hw1_zero : quantileWeight xs.length q1 ≈ zero := by
        unfold quantileWeight eqv zero ofInt
        rw [hr1]; simp
      have hleft : lerp (xs[lo1]'hlo1_lt) (xs[hi1]'hhi1_lt) (quantileWeight xs.length q1) ≈ xs[lo1]'hlo1_lt := by
        have hlerp_eq : lerp (xs[lo1]'hlo1_lt) (xs[hi1]'hhi1_lt) (quantileWeight xs.length q1) ≈
            lerp (xs[lo1]'hlo1_lt) (xs[hi1]'hhi1_lt) zero := by
          unfold lerp
          exact eqv_add (eqv_refl _) (eqv_mul hw1_zero (eqv_refl _))
        exact eqv_trans hlerp_eq (lerp_zero _ _)
      have hmid : xs[lo1]'hlo1_lt = xs[lo2]'hlo2_lt := by simp [hlo_eq]
      have hright : xs[lo2]'hlo2_lt ≤q lerp (xs[lo2]'hlo2_lt) (xs[hi2]'hhi2_lt) (quantileWeight xs.length q2) :=
        lerp_ge_left (sortedQ_getElem_le hs hlo2_lt hhi2_lt (quantileLo_le_hi xs.length q2))
          (quantileWeight_nonNeg xs.length q2)
      have hleft' : lerp (xs[lo1]'hlo1_lt) (xs[hi1]'hhi1_lt) (quantileWeight xs.length q1) ≈ xs[lo2]'hlo2_lt := by
        rw [← hmid]; exact hleft
      exact le_of_eqv_left (eqv_symm hleft') hright
    · have hr2 : quantileRem xs.length q2 ≠ 0 := by
        intro h0
        unfold quantileWeight le at hw_le
        rw [h0] at hw_le
        have hpos1 : (0 : Int) < (quantileRem xs.length q1 : Int) := by
          have := Nat.pos_of_ne_zero hr1; omega
        have hpos2 : (0 : Int) < (q2.den : Int) := den_int_pos q2
        have hprod : (0 : Int) < (quantileRem xs.length q1 : Int) * (q2.den : Int) := Int.mul_pos hpos1 hpos2
        simp at hw_le
        omega
      have hhi_eq : hi1 = hi2 := by
        dsimp only [hi1, hi2, quantileHi]
        rw [ite_eq_right hr1, ite_eq_right hr2]
        exact congrArg Nat.succ hlo_eq
      have hlo_val : xs[lo1]'hlo1_lt = xs[lo2]'hlo2_lt := by simp [hlo_eq]
      have hhi_val : xs[hi1]'hhi1_lt = xs[hi2]'hhi2_lt := by simp [hhi_eq]
      change lerp (xs[lo1]'hlo1_lt) (xs[hi1]'hhi1_lt) (quantileWeight xs.length q1) ≤q
        lerp (xs[lo2]'hlo2_lt) (xs[hi2]'hhi2_lt) (quantileWeight xs.length q2)
      rw [hlo_val, hhi_val]
      exact lerp_mono_t (sortedQ_getElem_le hs hlo2_lt hhi2_lt (quantileLo_le_hi xs.length q2)) hw_le

/-- **Theorem 2 (Quantile & Median Bounds)**:
For every sorted non-empty list `xs` and every `q ∈ [0, 1]`,
`min(xs) ≤ quantile xs q ≤ max(xs)`. -/
theorem quantile_bounds {xs : List Q} (h_ne : xs ≠ []) (hs : SortedQ xs)
    {q : Q} (hq0 : zero ≤q q) (hq1 : q ≤q one) :
    minQ xs h_ne ≤q quantile xs h_ne q hq1 ∧ quantile xs h_ne q hq1 ≤q maxQ xs h_ne := by
  constructor
  · exact le_of_eqv_left (quantile_zero xs h_ne) (quantile_monotonicity h_ne hs (le_refl zero) hq0 hq1)
  · exact le_of_eqv_right (quantile_one xs h_ne) (quantile_monotonicity h_ne hs hq0 hq1 (le_refl one))

/-- Corollary: `min(xs) ≤ median(xs) ≤ max(xs)`. -/
theorem median_bounds {xs : List Q} (h_ne : xs ≠ []) (hs : SortedQ xs) :
    minQ xs h_ne ≤q median xs h_ne ∧ median xs h_ne ≤q maxQ xs h_ne :=
  quantile_bounds h_ne hs (by unfold zero half ofInt le; decide) half_le_one

/-- Corollary: Full summary quantile monotonicity chain enforced by `src/stats.ts` & `src/schema.ts`:
`min ≤ q1 ≤ p50 ≤ q3 ≤ max`, `p50 ≤ p95 ≤ p99 ≤ max`, and `0 ≤ iqr`. -/
theorem summary_quantile_chain {xs : List Q} (h_ne : xs ≠ []) (hs : SortedQ xs) :
    minQ xs h_ne ≤q quantile xs h_ne quarter quarter_le_one ∧
    quantile xs h_ne quarter quarter_le_one ≤q median xs h_ne ∧
    median xs h_ne ≤q quantile xs h_ne threeQuarters threeQuarters_le_one ∧
    quantile xs h_ne threeQuarters threeQuarters_le_one ≤q maxQ xs h_ne ∧
    median xs h_ne ≤q quantile xs h_ne p95Q p95Q_le_one ∧
    quantile xs h_ne p95Q p95Q_le_one ≤q quantile xs h_ne p99Q p99Q_le_one ∧
    quantile xs h_ne p99Q p99Q_le_one ≤q maxQ xs h_ne ∧
    NonNeg (iqr xs h_ne) := by
  have h0q1 : zero ≤q quarter := by unfold zero quarter ofInt le; decide
  have hq1_50 : quarter ≤q half := by unfold quarter half le; decide
  have h50_q3 : half ≤q threeQuarters := by unfold half threeQuarters le; decide
  have h50_95 : half ≤q p95Q := by unfold half p95Q le; decide
  have h95_99 : p95Q ≤q p99Q := by unfold p95Q p99Q le; decide
  have hq1_q3 : quarter ≤q threeQuarters := le_trans hq1_50 h50_q3
  refine ⟨?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_⟩
  · exact (quantile_bounds h_ne hs h0q1 quarter_le_one).1
  · exact quantile_monotonicity h_ne hs h0q1 hq1_50 half_le_one
  · exact quantile_monotonicity h_ne hs (le_trans h0q1 hq1_50) h50_q3 threeQuarters_le_one
  · exact (quantile_bounds h_ne hs (le_trans h0q1 hq1_q3) threeQuarters_le_one).2
  · exact quantile_monotonicity h_ne hs (le_trans h0q1 hq1_50) h50_95 p95Q_le_one
  · exact quantile_monotonicity h_ne hs (le_trans h0q1 (le_trans hq1_50 h50_95)) h95_99 p99Q_le_one
  · exact (quantile_bounds h_ne hs (le_trans h0q1 (le_trans hq1_50 (le_trans h50_95 h95_99))) p99Q_le_one).2
  · exact nonNeg_sub (quantile_monotonicity h_ne hs h0q1 hq1_q3 threeQuarters_le_one)

/-- **Theorem 3 (Affine Scale-Equivariance)**:
For any scale `a`, any translation `b`, any non-empty list `xs`, and any quantile `q ∈ [0, 1]`,
`quantile (xs.map (fun x => a * x + b)) q ≈ a * quantile xs q + b`.
(When `0 ≤ a`, `sortedQ_map_affine` additionally guarantees that the mapped list remains sorted.) -/
theorem quantile_affine_equivariance {xs : List Q} (h_ne : xs ≠ []) (a b : Q)
    {q : Q} (hq1 : q ≤q one) :
    quantile (xs.map (fun x => a * x + b)) (by simp [h_ne]) q hq1 ≈
      a * quantile xs h_ne q hq1 + b := by
  unfold quantile
  simp only [List.length_map, List.getElem_map]
  exact lerp_affine a b _ _ _

private theorem eqv_neg {x y : Q} (h : x ≈ y) : -x ≈ -y := by
  change -x.num * (y.den : Int) = -y.num * (x.den : Int)
  rw [Int.neg_mul, Int.neg_mul, h]

/-- Corollary: IQR is translation-invariant and scale-equivariant:
`iqr (a·X + b) ≈ a · iqr X`.
The identity is positional for arbitrary `a`; it describes the IQR of the transformed
sample only when `0 ≤ a`, because a negative scale reverses the sort order. -/
theorem iqr_affine_scale {xs : List Q} (h_ne : xs ≠ []) (a b : Q) :
    iqr (xs.map (fun x => a * x + b)) (by simp [h_ne]) ≈ a * iqr xs h_ne := by
  unfold iqr
  have hq3 := quantile_affine_equivariance h_ne a b threeQuarters_le_one
  have hq1 := quantile_affine_equivariance h_ne a b quarter_le_one
  let x3 := quantile xs h_ne threeQuarters threeQuarters_le_one
  let x1 := quantile xs h_ne quarter quarter_le_one
  have hsub : (a * x3 + b) - (a * x1 + b) ≈ a * (x3 - x1) := by
    unfold eqv
    change ((a.num * x3.num * (b.den : Int) + b.num * ((a.den * x3.den : Nat) : Int)) *
        (((a.den * x1.den) * b.den : Nat) : Int) +
      (-(a.num * x1.num * (b.den : Int) + b.num * ((a.den * x1.den : Nat) : Int))) *
        (((a.den * x3.den) * b.den : Nat) : Int)) *
      ((a.den * (x3.den * x1.den) : Nat) : Int) =
    (a.num * (x3.num * (x1.den : Int) + (-x1.num) * (x3.den : Int))) *
      ((((a.den * x3.den) * b.den) * ((a.den * x1.den) * b.den) : Nat) : Int)
    simp only [Int.natCast_mul]
    grind
  exact eqv_trans (eqv_add hq3 (eqv_neg hq1)) hsub

-- Negating `[0, 1, 2]` reverses its order: the positional identity yields `-1`,
-- while the IQR of the re-sorted sample is `1`.
example :
    iqr ([ofInt 0, ofInt 1, ofInt 2].map (fun x => ofInt (-1) * x + zero)) (by simp) ≈ ofInt (-1) := by
  unfold eqv; decide +kernel
example : iqr [ofInt (-2), ofInt (-1), ofInt 0] (by simp) ≈ one := by
  unfold eqv; decide +kernel

/-! ### Re-sorted samples under decreasing affine maps -/

/-- Complementary positions either both land on observations, or interpolate
between reflected neighbors with complementary fractional weights. -/
private theorem reflected_positions {a b d m : Nat} (hd : 0 < d) (hsum : a + b = d * m) :
    (a / d + b / d = m ∧ a % d = 0 ∧ b % d = 0) ∨
    (a / d + b / d + 1 = m ∧ a % d + b % d = d ∧ a % d ≠ 0 ∧ b % d ≠ 0) := by
  have ha := Nat.div_add_mod a d
  have hr := Nat.mod_lt a hd
  by_cases h : a % d = 0
  · have hle : a / d ≤ m := Nat.le_of_mul_le_mul_left (by omega) hd
    have hb : b / d = m - a / d ∧ b % d = 0 := by
      apply (Nat.div_mod_unique hd).mpr
      rw [Nat.mul_sub_left_distrib]
      omega
    left
    omega
  · have hlt : a / d < m := Nat.lt_of_mul_lt_mul_left (by omega : d * (a / d) < d * m)
    have hmul := Nat.mul_le_mul_left d hlt
    rw [Nat.mul_succ] at hmul
    have hb : b / d = m - (a / d + 1) ∧ b % d = d - a % d := by
      apply (Nat.div_mod_unique hd).mpr
      rw [Nat.mul_sub_left_distrib, Nat.mul_succ]
      omega
    right
    omega

private theorem lerp_reflected (x y : Q) {r s d : Nat} (hd : 0 < d) (h : r + s = d) :
    lerp x y ⟨r, d, hd⟩ ≈ lerp y x ⟨s, d, hd⟩ := by
  have hs : (s : Int) = (d : Int) - r := by omega
  simp only [lerp, eqv, HAdd.hAdd, Add.add, add, HMul.hMul, Mul.mul, mul, HSub.hSub,
    Sub.sub, sub, neg, hs]
  grind

theorem complement_le_one {q : Q} (hq : zero ≤q q) : one - q ≤q one := by
  have hn := (nonNeg_iff q).mpr hq
  apply (le_one_iff _).mpr
  change 1 * (q.den : Int) + -q.num * 1 ≤ ((1 * q.den : Nat) : Int)
  simp [NonNeg] at hn ⊢
  omega

/-- Reversing the list exchanges q and 1 − q for all exact Type-7 quantiles. -/
theorem quantile_reverse {xs : List Q} (hne : xs ≠ []) {q : Q}
    (hq0 : zero ≤q q) (hq1 : q ≤q one) :
    quantile xs.reverse (by simp [hne]) q hq1 ≈
      quantile xs hne (one - q) (complement_le_one hq0) := by
  have hn := (nonNeg_iff q).mpr hq0
  have hu := (le_one_iff q).mp hq1
  have hden : (one - q).den = q.den := Nat.one_mul _
  have hnum : q.num.toNat + (one - q).num.toNat = q.den := by
    change q.num.toNat + (1 * (q.den : Int) + -q.num * 1).toNat = q.den
    unfold NonNeg at hn
    omega
  have hpos := reflected_positions q.den_pos
    (show q.num.toNat * (xs.length - 1) + (one - q).num.toNat * (xs.length - 1) =
      q.den * (xs.length - 1) by rw [← Nat.add_mul, hnum])
  unfold quantile
  simp only [List.length_reverse, List.getElem_reverse]
  rcases hpos with ⟨hlo, hr, hs⟩ | ⟨hlo, hsum, hr, hs⟩
  · simp only [quantileHi, quantileWeight, quantileRem, quantileLo, hden, hr, hs, ite_true]
    simp only [Nat.sub_eq_of_eq_add' hlo.symm]
    exact eqv_refl _
  · simp only [quantileHi, quantileWeight, quantileRem, quantileLo, hden, hr, hs, ite_false]
    rw [Nat.add_assoc] at hlo
    simp only [Nat.sub_add_eq, Nat.sub_eq_of_eq_add' hlo.symm, Nat.add_sub_cancel]
    exact lerp_reflected _ _ q.den_pos hsum

/-- For a nonpositive scale, reverse before mapping to keep the sample sorted. -/
theorem sortedQ_reverse_map_affine {xs : List Q} (hs : SortedQ xs) {a : Q}
    (ha : a ≤q zero) (b : Q) :
    SortedQ (xs.reverse.map (fun x => a * x + b)) := by
  unfold SortedQ at *
  rw [List.pairwise_map, List.pairwise_reverse]
  apply hs.imp
  intro x y hxy
  apply add_le_add _ (le_refl b)
  have han : a.num ≤ 0 := by simpa [le, zero, ofInt] using ha
  have h := Int.mul_le_mul_of_nonpos_left han hxy
  have hd := Int.mul_le_mul_of_nonneg_right h (Int.le_of_lt (den_int_pos a))
  change a.num * y.num * ((a.den * x.den : Nat) : Int) ≤
    a.num * x.num * ((a.den * y.den : Nat) : Int)
  simp only [Int.natCast_mul]
  grind

/-- The quantile of a decreasing affine image uses the complementary quantile
of the original sample. The reverse restores ascending order, including ties. -/
theorem quantile_decreasing_affine {xs : List Q} (hne : xs ≠ []) (hs : SortedQ xs)
    {a : Q} (ha : a ≤q zero) (b : Q) {q : Q} (hq0 : zero ≤q q) (hq1 : q ≤q one) :
    SortedQ (xs.reverse.map (fun x => a * x + b)) ∧
    quantile (xs.reverse.map (fun x => a * x + b)) (by simp [hne]) q hq1 ≈
      a * quantile xs hne (one - q) (complement_le_one hq0) + b := by
  refine ⟨sortedQ_reverse_map_affine hs ha b, ?_⟩
  exact eqv_trans (quantile_affine_equivariance (by simp [hne]) a b hq1)
    (eqv_add (eqv_mul (eqv_refl a) (quantile_reverse hne hq0 hq1)) (eqv_refl b))

/-- Reversal swaps the quartiles, negating the positional interquartile range. -/
theorem iqr_reverse {xs : List Q} (hne : xs ≠ []) :
    iqr xs.reverse (by simp [hne]) ≈ -iqr xs hne := by
  have h3 := quantile_reverse hne (by unfold le zero ofInt threeQuarters; decide) threeQuarters_le_one
  have h1 := quantile_reverse hne (by unfold le zero ofInt quarter; decide) quarter_le_one
  refine eqv_trans (eqv_add h3 (eqv_neg h1)) ?_
  have swap (x y : Q) : x - y ≈ -(y - x) := by
    simp only [eqv, HSub.hSub, Sub.sub, sub, add, Neg.neg, neg]
    grind
  exact swap (quantile xs hne quarter quarter_le_one)
    (quantile xs hne threeQuarters threeQuarters_le_one)

/-- For a re-sorted sample under a nonpositive scale, IQR scales by its magnitude. -/
theorem iqr_decreasing_affine {xs : List Q} (hne : xs ≠ []) (hs : SortedQ xs)
    {a : Q} (ha : a ≤q zero) (b : Q) :
    SortedQ (xs.reverse.map (fun x => a * x + b)) ∧
    iqr (xs.reverse.map (fun x => a * x + b)) (by simp [hne]) ≈ -a * iqr xs hne := by
  refine ⟨sortedQ_reverse_map_affine hs ha b, ?_⟩
  refine eqv_trans (iqr_affine_scale (by simp [hne]) a b) ?_
  refine eqv_trans (eqv_mul (eqv_refl a) (iqr_reverse hne)) ?_
  simp only [eqv, HMul.hMul, Mul.mul, mul, Neg.neg, neg]
  grind

private theorem fence_image (a b k x w : Q) :
    (a * x + b) - k * (-a * w) ≈ a * (x + k * w) + b ∧
    (a * x + b) + k * (-a * w) ≈ a * (x - k * w) + b := by
  simp only [eqv, HAdd.hAdd, Add.add, add, HMul.hMul, Mul.mul, mul, HSub.hSub,
    Sub.sub, sub, Neg.neg, neg]
  constructor <;> grind

/-- The lower and upper Tukey fences in `detectOutliers` exchange roles under
a decreasing affine map, for any common multiplier k (including zero IQR). -/
theorem tukey_fences_decreasing_affine {xs : List Q} (hne : xs ≠ []) (hs : SortedQ xs)
    {a : Q} (ha : a ≤q zero) (b k : Q) :
    let ys := xs.reverse.map (fun x => a * x + b)
    let hy : ys ≠ [] := by simp [ys, hne]
    quantile ys hy quarter quarter_le_one - k * iqr ys hy ≈
      a * (quantile xs hne threeQuarters threeQuarters_le_one + k * iqr xs hne) + b ∧
    quantile ys hy threeQuarters threeQuarters_le_one + k * iqr ys hy ≈
      a * (quantile xs hne quarter quarter_le_one - k * iqr xs hne) + b := by
  have h1 := (quantile_decreasing_affine hne hs ha b
    (by unfold le zero ofInt quarter; decide) quarter_le_one).2
  have h3 := (quantile_decreasing_affine hne hs ha b
    (by unfold le zero ofInt threeQuarters; decide) threeQuarters_le_one).2
  have hw := eqv_mul (eqv_refl k) (iqr_decreasing_affine hne hs ha b).2
  exact ⟨eqv_trans (eqv_add h1 (eqv_neg hw)) (fence_image a b k _ _).1,
    eqv_trans (eqv_add h3 hw) (fence_image a b k _ _).2⟩

/-! ## Section 3: Fleming & Wallace (1986) Geometric Mean Ratio Baseline-Independence -/

/-- All elements in a workload vector are strictly positive (`v > 0`). -/
def AllPos (xs : List Q) : Prop :=
  ∀ x ∈ xs, Pos x

/-- Exact product of a list of rationals (`∏ x_i`). -/
def prodQ : List Q → Q
  | [] => one
  | x :: xs => x * prodQ xs

/-- Element-wise ratio vector `A / B`. -/
def ratioList (a b : List Q) : List Q :=
  List.zipWith Q.divPos a b

/-- Exact product of element-wise ratios `∏ (a_i / b_i) = geomean(A/B)^n`. -/
def ratioProd (a b : List Q) : Q :=
  prodQ (ratioList a b)

theorem pos_prodQ {xs : List Q} (h : AllPos xs) : Pos (prodQ xs) := by
  induction xs with
  | nil => exact pos_one
  | cons x xs ih =>
    exact pos_mul (h x List.mem_cons_self) (ih (fun y hy => h y (List.mem_cons_of_mem x hy)))

theorem allPos_ratioList {a b : List Q} (ha : AllPos a) (hb : AllPos b) :
    AllPos (ratioList a b) := by
  induction a generalizing b with
  | nil => intro x hx; cases hx
  | cons x xs ih =>
    cases b with
    | nil => intro z hz; cases hz
    | cons y ys =>
      intro z hz
      simp only [ratioList, List.zipWith_cons_cons, List.mem_cons] at hz
      cases hz with
      | inl heq =>
        subst heq
        exact pos_divPos (ha x List.mem_cons_self) (hb y List.mem_cons_self)
      | inr hmem =>
        exact ih (fun u hu => ha u (List.mem_cons_of_mem x hu))
          (fun v hv => hb v (List.mem_cons_of_mem y hv)) z hmem

theorem pos_ratioProd {a b : List Q} (ha : AllPos a) (hb : AllPos b) :
    Pos (ratioProd a b) :=
  pos_prodQ (allPos_ratioList ha hb)

/-- Exact factorization: `∏ (a_i / b_i) ≈ (∏ a_i) / (∏ b_i)`. -/
theorem ratioProd_eq_div_prodQ : ∀ {a b : List Q},
    a.length = b.length → AllPos a → AllPos b →
    ratioProd a b ≈ divPos (prodQ a) (prodQ b)
  | [], [], _, _, _ => by
    unfold ratioProd ratioList prodQ divPos
    exact eqv_symm (mul_invPos_cancel pos_one)
  | x :: xs, y :: ys, hlen, ha, hb => by
    have hlen' : xs.length = ys.length := Nat.succ.inj hlen
    have hx : Pos x := ha x List.mem_cons_self
    have hy : Pos y := hb y List.mem_cons_self
    have hxs : AllPos xs := fun u hu => ha u (List.mem_cons_of_mem x hu)
    have hys : AllPos ys := fun v hv => hb v (List.mem_cons_of_mem y hv)
    have ih := ratioProd_eq_div_prodQ hlen' hxs hys
    have hpy : Pos (prodQ ys) := pos_prodQ hys
    change divPos x y * ratioProd xs ys ≈ divPos (x * prodQ xs) (y * prodQ ys)
    have step1 : divPos x y * ratioProd xs ys ≈ divPos x y * divPos (prodQ xs) (prodQ ys) :=
      eqv_mul (eqv_refl _) ih
    have step2 : divPos x y * divPos (prodQ xs) (prodQ ys) ≈
        (x * prodQ xs) * (invPos y * invPos (prodQ ys)) := by
      unfold divPos eqv
      change ((x.num * (invPos y).num) * ((prodQ xs).num * (invPos (prodQ ys)).num)) *
          (((x.den * (prodQ xs).den) * ((invPos y).den * (invPos (prodQ ys)).den) : Nat) : Int) =
        ((x.num * (prodQ xs).num) * ((invPos y).num * (invPos (prodQ ys)).num)) *
          (((x.den * (invPos y).den) * ((prodQ xs).den * (invPos (prodQ ys)).den) : Nat) : Int)
      simp only [Int.natCast_mul]
      grind
    have step3 : (x * prodQ xs) * (invPos y * invPos (prodQ ys)) ≈
        divPos (x * prodQ xs) (y * prodQ ys) :=
      eqv_mul (eqv_refl _) (eqv_symm (invPos_mul hy hpy))
    exact eqv_trans step1 (eqv_trans step2 step3)

/-- **Theorem 4 (Fleming & Wallace 1986 — Exact Baseline Cancellation)**:
For any positive equal-length workload vectors `A, B, C`,
`ratioProd A C / ratioProd B C ≈ ratioProd A B`,
proving `geomean(A/C) / geomean(B/C) = geomean(A/B)` identically for ANY reference baseline `C`. -/
theorem fleming_wallace_ratio_cancellation {a b c : List Q}
    (hab : a.length = b.length) (hbc : b.length = c.length)
    (ha : AllPos a) (hb : AllPos b) (hc : AllPos c) :
    divPos (ratioProd a c) (ratioProd b c) ≈ ratioProd a b := by
  have hac : a.length = c.length := hab.trans hbc
  have hpb : Pos (prodQ b) := pos_prodQ hb
  have hpc : Pos (prodQ c) := pos_prodQ hc
  have h1 := ratioProd_eq_div_prodQ hac ha hc
  have h2 := ratioProd_eq_div_prodQ hbc hb hc
  have h3 := ratioProd_eq_div_prodQ hab ha hb
  have hd_eq : divPos (ratioProd a c) (ratioProd b c) ≈
      divPos (divPos (prodQ a) (prodQ c)) (divPos (prodQ b) (prodQ c)) :=
    divPos_eqv (pos_ratioProd hb hc) (pos_divPos hpb hpc) h1 h2
  have hinv : invPos (divPos (prodQ b) (prodQ c)) ≈ invPos (prodQ b) * prodQ c :=
    eqv_trans (invPos_mul hpb (pos_invPos hpc)) (eqv_mul (eqv_refl _) (invPos_invPos hpc))
  have hsimp : divPos (divPos (prodQ a) (prodQ c)) (divPos (prodQ b) (prodQ c)) ≈
      divPos (prodQ a) (prodQ b) := by
    have s1 : divPos (divPos (prodQ a) (prodQ c)) (divPos (prodQ b) (prodQ c)) ≈
        (prodQ a * invPos (prodQ c)) * (invPos (prodQ b) * prodQ c) :=
      eqv_mul (eqv_refl _) hinv
    have s2 : (prodQ a * invPos (prodQ c)) * (invPos (prodQ b) * prodQ c) ≈
        (prodQ a * invPos (prodQ b)) * (invPos (prodQ c) * prodQ c) := by
      unfold eqv
      change (((prodQ a).num * (invPos (prodQ c)).num) * ((invPos (prodQ b)).num * (prodQ c).num)) *
          ((((prodQ a).den * (invPos (prodQ b)).den) * ((invPos (prodQ c)).den * (prodQ c).den) : Nat) : Int) =
        (((prodQ a).num * (invPos (prodQ b)).num) * ((invPos (prodQ c)).num * (prodQ c).num)) *
          ((((prodQ a).den * (invPos (prodQ c)).den) * ((invPos (prodQ b)).den * (prodQ c).den) : Nat) : Int)
      simp only [Int.natCast_mul]
      grind
    have s3 : (prodQ a * invPos (prodQ b)) * (invPos (prodQ c) * prodQ c) ≈ divPos (prodQ a) (prodQ b) :=
      eqv_trans (eqv_mul (eqv_refl _) (invPos_mul_cancel hpc)) (mul_one _)
    exact eqv_trans s1 (eqv_trans s2 s3)
  exact eqv_trans hd_eq (eqv_trans hsimp (eqv_symm h3))

/-- **Theorem 5 (Fleming & Wallace — Ranking Baseline-Independence)**:
Comparing candidate `A` against candidate `B` via normalized geometric-mean ratios
yields the EXACT SAME ordering under ANY two positive reference baselines `C` and `D`:
`ratioProd A C ≤ ratioProd B C ↔ ratioProd A D ≤ ratioProd B D`. -/
theorem fleming_wallace_baseline_independence {a b c d : List Q}
    (hab : a.length = b.length) (hbc : b.length = c.length) (hcd : c.length = d.length)
    (ha : AllPos a) (hb : AllPos b) (hc : AllPos c) (hd : AllPos d) :
    ratioProd a c ≤q ratioProd b c ↔ ratioProd a d ≤q ratioProd b d := by
  have hac : a.length = c.length := hab.trans hbc
  have had : a.length = d.length := hac.trans hcd
  have hbd : b.length = d.length := hbc.trans hcd
  have hpc : Pos (prodQ c) := pos_prodQ hc
  have hpd : Pos (prodQ d) := pos_prodQ hd
  have hca : ratioProd a c ≈ divPos (prodQ a) (prodQ c) := ratioProd_eq_div_prodQ hac ha hc
  have hcb : ratioProd b c ≈ divPos (prodQ b) (prodQ c) := ratioProd_eq_div_prodQ hbc hb hc
  have hda : ratioProd a d ≈ divPos (prodQ a) (prodQ d) := ratioProd_eq_div_prodQ had ha hd
  have hdb : ratioProd b d ≈ divPos (prodQ b) (prodQ d) := ratioProd_eq_div_prodQ hbd hb hd
  have lhs_iff : ratioProd a c ≤q ratioProd b c ↔ prodQ a ≤q prodQ b := by
    constructor
    · intro h
      have h' : prodQ a * invPos (prodQ c) ≤q prodQ b * invPos (prodQ c) :=
        le_of_eqv_left hca (le_of_eqv_right hcb h)
      exact (mul_le_mul_right_iff (pos_invPos hpc)).mp h'
    · intro h
      have h' := (mul_le_mul_right_iff (pos_invPos hpc)).mpr h
      exact le_of_eqv_left (eqv_symm hca) (le_of_eqv_right (eqv_symm hcb) h')
  have rhs_iff : ratioProd a d ≤q ratioProd b d ↔ prodQ a ≤q prodQ b := by
    constructor
    · intro h
      have h' : prodQ a * invPos (prodQ d) ≤q prodQ b * invPos (prodQ d) :=
        le_of_eqv_left hda (le_of_eqv_right hdb h)
      exact (mul_le_mul_right_iff (pos_invPos hpd)).mp h'
    · intro h
      have h' := (mul_le_mul_right_iff (pos_invPos hpd)).mpr h
      exact le_of_eqv_left (eqv_symm hda) (le_of_eqv_right (eqv_symm hdb) h')
  exact lhs_iff.trans rhs_iff.symm

/-- **Theorem 6 (Reciprocal Symmetry)**:
`lower-is-better` and `higher-is-better` geometric-mean speedups are exact reciprocals:
`ratioProd A B * ratioProd B A ≈ 1`. -/
theorem fleming_wallace_reciprocal_symmetry {a b : List Q}
    (hab : a.length = b.length) (ha : AllPos a) (hb : AllPos b) :
    ratioProd a b * ratioProd b a ≈ one := by
  have h1 := ratioProd_eq_div_prodQ hab ha hb
  have h2 := ratioProd_eq_div_prodQ hab.symm hb ha
  have hpa : Pos (prodQ a) := pos_prodQ ha
  have hpb : Pos (prodQ b) := pos_prodQ hb
  have step1 : ratioProd a b * ratioProd b a ≈ divPos (prodQ a) (prodQ b) * divPos (prodQ b) (prodQ a) :=
    eqv_mul h1 h2
  have step2 : divPos (prodQ a) (prodQ b) * divPos (prodQ b) (prodQ a) ≈
      (prodQ a * invPos (prodQ a)) * (prodQ b * invPos (prodQ b)) := by
    unfold divPos eqv
    change (((prodQ a).num * (invPos (prodQ b)).num) * ((prodQ b).num * (invPos (prodQ a)).num)) *
        ((((prodQ a).den * (invPos (prodQ a)).den) * ((prodQ b).den * (invPos (prodQ b)).den) : Nat) : Int) =
      (((prodQ a).num * (invPos (prodQ a)).num) * ((prodQ b).num * (invPos (prodQ b)).num)) *
        ((((prodQ a).den * (invPos (prodQ b)).den) * ((prodQ b).den * (invPos (prodQ a)).den) : Nat) : Int)
    simp only [Int.natCast_mul]
    grind
  exact eqv_trans step1 (eqv_trans step2 (eqv_trans (eqv_mul (mul_invPos_cancel hpa) (mul_invPos_cancel hpb)) (mul_one one)))

/-- **Theorem 7 (Geometric Mean Positive Homogeneity)**:
Scaling every workload value by `k` scales `prodQ` by `k^n` (i.e., `geomean(k · A) = k · geomean(A)`). -/
theorem prodQ_scale (k : Q) : ∀ (xs : List Q),
    prodQ (xs.map (fun x => k * x)) ≈ Q.pow k xs.length * prodQ xs
  | [] => by
    unfold prodQ Q.pow
    exact eqv_symm (one_mul one)
  | x :: xs => by
    simp only [List.map_cons, List.length_cons, prodQ, Q.pow]
    have ih := prodQ_scale k xs
    have s1 : (k * x) * prodQ (xs.map (fun y => k * y)) ≈ (k * x) * (Q.pow k xs.length * prodQ xs) :=
      eqv_mul (eqv_refl _) ih
    have s2 : (k * x) * (Q.pow k xs.length * prodQ xs) ≈ (k * Q.pow k xs.length) * (x * prodQ xs) := by
      unfold eqv
      change ((k.num * x.num) * ((Q.pow k xs.length).num * (prodQ xs).num)) *
          (((k.den * (Q.pow k xs.length).den) * (x.den * (prodQ xs).den) : Nat) : Int) =
        ((k.num * (Q.pow k xs.length).num) * (x.num * (prodQ xs).num)) *
          (((k.den * x.den) * ((Q.pow k xs.length).den * (prodQ xs).den) : Nat) : Int)
      simp only [Int.natCast_mul]
      grind
    exact eqv_trans s1 s2

/-- **Theorem 8 (Geometric Mean Bounds)**:
For any positive list `xs` bounded by `lo ≤ x ≤ hi` (`0 < lo`), `lo^n ≤ prodQ xs ≤ hi^n`,
establishing `min(xs) ≤ geomean(xs) ≤ max(xs)`. -/
theorem prodQ_bounds {lo hi : Q} (hlo : Pos lo) : ∀ {xs : List Q},
    AllPos xs → (∀ x ∈ xs, lo ≤q x ∧ x ≤q hi) →
    Q.pow lo xs.length ≤q prodQ xs ∧ prodQ xs ≤q Q.pow hi xs.length
  | [], _, _ => ⟨le_refl one, le_refl one⟩
  | x :: xs, hpos, hbd => by
    have hx_bd := hbd x List.mem_cons_self
    have hx_pos : Pos x := hpos x List.mem_cons_self
    have hlo_nn : zero ≤q lo := (nonNeg_iff lo).mp (Int.le_of_lt hlo)
    have hhi_nn : NonNeg hi := (nonNeg_iff hi).mpr (le_trans hlo_nn (le_trans hx_bd.1 hx_bd.2))
    have ih := prodQ_bounds hlo
      (fun y hy => hpos y (List.mem_cons_of_mem x hy))
      (fun y hy => hbd y (List.mem_cons_of_mem x hy))
    have hlo_pow_nn : NonNeg (Q.pow lo xs.length) := Int.le_of_lt (pos_pow hlo xs.length)
    have hprod_nn : NonNeg (prodQ xs) := Int.le_of_lt (pos_prodQ (fun y hy => hpos y (List.mem_cons_of_mem x hy)))
    constructor
    · exact le_trans (mul_le_mul_right hlo_pow_nn hx_bd.1)
        (mul_le_mul_left (Int.le_of_lt hx_pos) ih.1)
    · exact le_trans (mul_le_mul_right hprod_nn hx_bd.2)
        (mul_le_mul_left hhi_nn ih.2)

/-- Type-7 interpolation selects a single observed rank precisely on a grid point. -/
theorem same_rank_iff (n : Nat) (q : Q) :
    quantileHi n q = quantileLo n q ↔ q.den ∣ q.num.toNat * (n - 1) := by
  rw [Nat.dvd_iff_mod_eq_zero]
  unfold quantileHi quantileRem
  split <;> omega

/-- Quantiles never interpolate across a skipped sample. -/
theorem interpolation_width (n : Nat) (q : Q) :
    quantileHi n q - quantileLo n q ≤ 1 := by
  unfold quantileHi
  split <;> omega

/-- A singleton report uses the same sample for every percentile. -/
theorem singleton_ranks (q : Q) :
    quantileLo 1 q = 0 ∧ quantileHi 1 q = 0 ∧ quantileRem 1 q = 0 := by
  simp [quantileHi, quantileLo, quantileRem]

theorem odd_median_ranks (k : Nat) :
    quantileLo (2*k + 1) half = k ∧ quantileHi (2*k + 1) half = k := by
  simp [quantileHi, quantileLo, quantileRem, half]

theorem even_median_ranks (k : Nat) :
    quantileLo (2*k + 2) half = k ∧ quantileHi (2*k + 2) half = k+1 ∧
      quantileRem (2*k + 2) half = 1 := by
  simp only [quantileHi, quantileLo, quantileRem, half, Int.toNat_one, Nat.one_mul]
  split <;> omega

/-- The quartile endpoints use reflected indices for every sample size. -/
theorem complementary_quartile_ranks (n : Nat) :
    quantileLo n quarter + quantileHi n threeQuarters = n - 1 ∧
    quantileLo n threeQuarters + quantileHi n quarter = n - 1 := by
  let hi (p : Nat) := if p % 4 = 0 then p / 4 else p / 4 + 1
  change (1 * (n - 1)) / 4 + hi (3 * (n - 1)) = n - 1 ∧
    (3 * (n - 1)) / 4 + hi (1 * (n - 1)) = n - 1
  simp only [Nat.one_mul, hi]
  split <;> split <;> omega

/-- For nonempty samples the upper rank reaches the maximum through 20
    observations for p95 and through 100 for p99. Both cutoffs are inclusive. -/
theorem tail_rank_cutoffs (n : Nat) :
    (quantileHi n p95Q = n - 1 ↔ n ≤ 20) ∧
    (quantileHi n p99Q = n - 1 ↔ n ≤ 100) := by
  let hi (p : Nat) := if p % 100 = 0 then p / 100 else p / 100 + 1
  change (hi (95 * (n - 1)) = n - 1 ↔ n ≤ 20) ∧ (hi (99 * (n - 1)) = n - 1 ↔ n ≤ 100)
  unfold hi
  constructor <;> split <;> omega

end BenchmarkMethodologyFormal
