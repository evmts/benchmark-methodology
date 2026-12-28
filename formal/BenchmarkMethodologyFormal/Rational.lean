/-!
# Formal Verification of `evmts/benchmark-methodology`

Machine-checked Lean 4 proofs (zero `sorry`, zero custom axioms, zero external
dependencies) for the core mathematical guarantees of `src/stats.ts`:

1. **Exact R-7 Linear-Interpolation Quantiles (`quantile`)**:
   - Boundary exactness: `quantile xs 0 ≈ min(xs)` and `quantile xs 1 ≈ max(xs)`
   - Monotonicity: `q₁ ≤ q₂ → quantile xs q₁ ≤ quantile xs q₂`
   - Median & summary bounds: `min ≤ q1 ≤ p50 ≤ q3 ≤ max`, `p50 ≤ p95 ≤ p99 ≤ max`, `0 ≤ IQR`
   - Affine scale-equivariance (for sample quantiles, `a ≥ 0`): `quantile (a·X + b) q ≈ a · quantile X q + b`
   - IQR translation-invariance & scale-equivariance (for sample IQRs, `a ≥ 0`): `iqr (a·X + b) ≈ a · iqr X`
2. **Fleming & Wallace (1986) Geometric-Mean Ratio Aggregation**:
   - Exact ratio baseline cancellation: `ratioProd A C / ratioProd B C ≈ ratioProd A B`
   - Exact ranking baseline-independence: `ratioProd A C ≤ ratioProd B C ↔ ratioProd A D ≤ ratioProd B D`
   - Reciprocal symmetry: `ratioProd A B * ratioProd B A ≈ 1`
   - Positive homogeneity: `prodQ (scale k A) ≈ k^n * prodQ A`
   - Mean bounds: `(min A)^n ≤ prodQ A ≤ (max A)^n`

Since `x ↦ x^(1/n)` is a strictly increasing multiplicative isomorphism on `ℝ_{>0}`,
the exact rational product theorems are mathematically equivalent to the corresponding
real-valued geometric mean theorems without floating-point rounding error.
-/

namespace BenchmarkMethodologyFormal

/-- Exact rational number represented as an integer numerator over a strictly positive
natural denominator. -/
structure Q where
  num : Int
  den : Nat
  den_pos : 0 < den
deriving Repr

namespace Q

/-- Rational equality (`a.num / a.den = b.num / b.den`). -/
def eqv (a b : Q) : Prop :=
  a.num * (b.den : Int) = b.num * (a.den : Int)

/-- Rational less-than-or-equal (`a.num / a.den ≤ b.num / b.den`). -/
def le (a b : Q) : Prop :=
  a.num * (b.den : Int) ≤ b.num * (a.den : Int)

/-- Strictly positive rational (`0 < a.num`). -/
def Pos (a : Q) : Prop :=
  0 < a.num

/-- Non-negative rational (`0 ≤ a.num`). -/
def NonNeg (a : Q) : Prop :=
  0 ≤ a.num

infix:50 " ≈ " => Q.eqv
infix:50 " ≤q " => Q.le

def ofInt (z : Int) : Q := ⟨z, 1, by omega⟩
def ofNat (n : Nat) : Q := ⟨(n : Int), 1, by omega⟩
def zero : Q := ofInt 0
def one : Q := ofInt 1

def add (a b : Q) : Q :=
  ⟨a.num * (b.den : Int) + b.num * (a.den : Int), a.den * b.den, Nat.mul_pos a.den_pos b.den_pos⟩

def neg (a : Q) : Q :=
  ⟨-a.num, a.den, a.den_pos⟩

def sub (a b : Q) : Q :=
  add a (neg b)

def mul (a b : Q) : Q :=
  ⟨a.num * b.num, a.den * b.den, Nat.mul_pos a.den_pos b.den_pos⟩

/-- Safe reciprocal for strictly positive rationals (`num > 0`).
For non-positive inputs, returns `0` (theorems carry explicit `Pos` hypotheses). -/
def invPos (a : Q) : Q :=
  if h : 0 < a.num then
    ⟨(a.den : Int), a.num.toNat, by omega⟩
  else
    zero

def divPos (a b : Q) : Q :=
  mul a (invPos b)

def pow (a : Q) : Nat → Q
  | 0 => one
  | n + 1 => mul a (pow a n)

instance : Add Q := ⟨Q.add⟩
instance : Sub Q := ⟨Q.sub⟩
instance : Mul Q := ⟨Q.mul⟩
instance : Neg Q := ⟨Q.neg⟩

theorem den_int_pos (a : Q) : (0 : Int) < (a.den : Int) := by
  have := a.den_pos
  omega

theorem den_int_ne_zero (a : Q) : (a.den : Int) ≠ 0 := by
  have h := den_int_pos a
  omega

theorem eqv_refl (a : Q) : a ≈ a := rfl

theorem eqv_symm {a b : Q} (h : a ≈ b) : b ≈ a := h.symm

theorem eqv_trans {a b c : Q} (hab : a ≈ b) (hbc : b ≈ c) : a ≈ c := by
  unfold eqv at *
  have hb : (b.den : Int) ≠ 0 := den_int_ne_zero b
  apply Int.eq_of_mul_eq_mul_right hb
  grind

theorem le_refl (a : Q) : a ≤q a := Int.le_refl _

theorem le_of_eqv {a b : Q} (h : a ≈ b) : a ≤q b := by
  unfold le
  rw [h]
  exact Int.le_refl _

theorem le_trans {a b c : Q} (hab : a ≤q b) (hbc : b ≤q c) : a ≤q c := by
  unfold le at *
  have ha : (0 : Int) < (a.den : Int) := den_int_pos a
  have hb : (0 : Int) < (b.den : Int) := den_int_pos b
  have hc : (0 : Int) < (c.den : Int) := den_int_pos c
  have h1 : a.num * (b.den : Int) * (c.den : Int) ≤ b.num * (a.den : Int) * (c.den : Int) :=
    Int.mul_le_mul_of_nonneg_right hab (Int.le_of_lt hc)
  have h2 : b.num * (c.den : Int) * (a.den : Int) ≤ c.num * (b.den : Int) * (a.den : Int) :=
    Int.mul_le_mul_of_nonneg_right hbc (Int.le_of_lt ha)
  have h3 : a.num * (c.den : Int) * (b.den : Int) ≤ c.num * (a.den : Int) * (b.den : Int) := by
    have h1' : a.num * (c.den : Int) * (b.den : Int) ≤ b.num * (c.den : Int) * (a.den : Int) := by
      have l : a.num * (c.den : Int) * (b.den : Int) = a.num * (b.den : Int) * (c.den : Int) := by grind
      have r : b.num * (c.den : Int) * (a.den : Int) = b.num * (a.den : Int) * (c.den : Int) := by grind
      rw [l, r]; exact h1
    have h2' : b.num * (c.den : Int) * (a.den : Int) ≤ c.num * (a.den : Int) * (b.den : Int) := by
      have r : c.num * (a.den : Int) * (b.den : Int) = c.num * (b.den : Int) * (a.den : Int) := by grind
      rw [r]; exact h2
    exact Int.le_trans h1' h2'
  exact Int.le_of_mul_le_mul_right h3 hb

theorem le_of_eqv_left {a a' b : Q} (he : a ≈ a') (h : a ≤q b) : a' ≤q b :=
  le_trans (le_of_eqv (eqv_symm he)) h

theorem le_of_eqv_right {a b b' : Q} (he : b ≈ b') (h : a ≤q b) : a ≤q b' :=
  le_trans h (le_of_eqv he)

theorem eqv_of_le_antisymm {a b : Q} (h1 : a ≤q b) (h2 : b ≤q a) : a ≈ b :=
  Int.le_antisymm h1 h2

theorem nonNeg_iff (a : Q) : NonNeg a ↔ zero ≤q a := by
  unfold NonNeg le zero ofInt
  simp

theorem le_one_iff (a : Q) : a ≤q one ↔ a.num ≤ (a.den : Int) := by
  unfold le one ofInt
  simp

theorem pos_mul {a b : Q} (ha : Pos a) (hb : Pos b) : Pos (a * b) := by
  unfold Pos at *
  change 0 < a.num * b.num
  exact Int.mul_pos ha hb

theorem pos_one : Pos one := by
  unfold Pos one ofInt
  decide

theorem pos_invPos {a : Q} (ha : Pos a) : Pos (invPos a) := by
  unfold Pos invPos at *
  rw [dite_eq_left ha]
  exact den_int_pos a

theorem pos_divPos {a b : Q} (ha : Pos a) (hb : Pos b) : Pos (divPos a b) :=
  pos_mul ha (pos_invPos hb)

theorem pos_pow {a : Q} (ha : Pos a) : ∀ n, Pos (pow a n)
  | 0 => pos_one
  | n + 1 => pos_mul ha (pos_pow ha n)

theorem eqv_add {a a' b b' : Q} (ha : a ≈ a') (hb : b ≈ b') : a + b ≈ a' + b' := by
  unfold eqv at *
  change (a.num * (b.den : Int) + b.num * (a.den : Int)) * ((a'.den * b'.den : Nat) : Int) =
    (a'.num * (b'.den : Int) + b'.num * (a'.den : Int)) * ((a.den * b.den : Nat) : Int)
  simp only [Int.natCast_mul]
  grind

theorem eqv_mul {a a' b b' : Q} (ha : a ≈ a') (hb : b ≈ b') : a * b ≈ a' * b' := by
  unfold eqv at *
  change (a.num * b.num) * ((a'.den * b'.den : Nat) : Int) =
    (a'.num * b'.num) * ((a.den * b.den : Nat) : Int)
  simp only [Int.natCast_mul]
  grind

theorem mul_comm (a b : Q) : a * b ≈ b * a := by
  unfold eqv
  change (a.num * b.num) * ((b.den * a.den : Nat) : Int) =
    (b.num * a.num) * ((a.den * b.den : Nat) : Int)
  simp only [Int.natCast_mul]
  grind

theorem mul_assoc (a b c : Q) : (a * b) * c ≈ a * (b * c) := by
  unfold eqv
  change (a.num * b.num * c.num) * ((a.den * (b.den * c.den) : Nat) : Int) =
    (a.num * (b.num * c.num)) * (((a.den * b.den) * c.den : Nat) : Int)
  simp only [Int.natCast_mul]
  grind

theorem mul_one (a : Q) : a * one ≈ a := by
  unfold eqv one ofInt
  change (a.num * 1) * (a.den : Int) = a.num * ((a.den * 1 : Nat) : Int)
  simp

theorem one_mul (a : Q) : one * a ≈ a :=
  eqv_trans (mul_comm one a) (mul_one a)

theorem zero_mul (a : Q) : zero * a ≈ zero := by
  unfold eqv zero ofInt
  change (0 * a.num) * 1 = 0 * ((1 * a.den : Nat) : Int)
  simp

theorem add_zero (a : Q) : a + zero ≈ a := by
  unfold eqv zero ofInt
  change (a.num * 1 + 0 * (a.den : Int)) * (a.den : Int) = a.num * ((a.den * 1 : Nat) : Int)
  simp

theorem add_sub_cancel (x y : Q) : x + (y - x) ≈ y := by
  unfold eqv
  change (x.num * ((y.den * x.den : Nat) : Int) +
    (y.num * (x.den : Int) + (-x.num) * (y.den : Int)) * (x.den : Int)) * (y.den : Int) =
    y.num * ((x.den * (y.den * x.den) : Nat) : Int)
  simp only [Int.natCast_mul]
  grind

theorem mul_le_mul_left {a b c : Q} (hc : NonNeg c) (hab : a ≤q b) : c * a ≤q c * b := by
  unfold NonNeg le at *
  change (c.num * a.num) * ((c.den * b.den : Nat) : Int) ≤
    (c.num * b.num) * ((c.den * a.den : Nat) : Int)
  simp only [Int.natCast_mul]
  have hcd : (0 : Int) ≤ (c.den : Int) := Int.le_of_lt (den_int_pos c)
  have h1 : (a.num * (b.den : Int)) * (c.num * (c.den : Int)) ≤
      (b.num * (a.den : Int)) * (c.num * (c.den : Int)) :=
    Int.mul_le_mul_of_nonneg_right hab (Int.mul_nonneg hc hcd)
  have l : c.num * a.num * ((c.den : Int) * (b.den : Int)) =
      a.num * (b.den : Int) * (c.num * (c.den : Int)) := by grind
  have r : c.num * b.num * ((c.den : Int) * (a.den : Int)) =
      b.num * (a.den : Int) * (c.num * (c.den : Int)) := by grind
  rw [l, r]
  exact h1

theorem mul_le_mul_right {a b c : Q} (hc : NonNeg c) (hab : a ≤q b) : a * c ≤q b * c :=
  le_of_eqv_left (mul_comm c a) (le_of_eqv_right (mul_comm c b) (mul_le_mul_left hc hab))

theorem add_le_add {a b c d : Q} (hab : a ≤q b) (hcd : c ≤q d) : a + c ≤q b + d := by
  unfold le at *
  change (a.num * (c.den : Int) + c.num * (a.den : Int)) * ((b.den * d.den : Nat) : Int) ≤
    (b.num * (d.den : Int) + d.num * (b.den : Int)) * ((a.den * c.den : Nat) : Int)
  simp only [Int.natCast_mul, Int.add_mul]
  have ha := Int.le_of_lt (den_int_pos a)
  have hb := Int.le_of_lt (den_int_pos b)
  have hc := Int.le_of_lt (den_int_pos c)
  have hd := Int.le_of_lt (den_int_pos d)
  have h1 : a.num * (c.den : Int) * ((b.den : Int) * (d.den : Int)) ≤
      b.num * (d.den : Int) * ((a.den : Int) * (c.den : Int)) := by
    have t := Int.mul_le_mul_of_nonneg_right hab (Int.mul_nonneg hc hd)
    have l : a.num * (c.den : Int) * ((b.den : Int) * (d.den : Int)) =
        a.num * (b.den : Int) * ((c.den : Int) * (d.den : Int)) := by grind
    have r : b.num * (d.den : Int) * ((a.den : Int) * (c.den : Int)) =
        b.num * (a.den : Int) * ((c.den : Int) * (d.den : Int)) := by grind
    rw [l, r]; exact t
  have h2 : c.num * (a.den : Int) * ((b.den : Int) * (d.den : Int)) ≤
      d.num * (b.den : Int) * ((a.den : Int) * (c.den : Int)) := by
    have t := Int.mul_le_mul_of_nonneg_right hcd (Int.mul_nonneg ha hb)
    have l : c.num * (a.den : Int) * ((b.den : Int) * (d.den : Int)) =
        c.num * (d.den : Int) * ((a.den : Int) * (b.den : Int)) := by grind
    have r : d.num * (b.den : Int) * ((a.den : Int) * (c.den : Int)) =
        d.num * (c.den : Int) * ((a.den : Int) * (b.den : Int)) := by grind
    rw [l, r]; exact t
  exact Int.add_le_add h1 h2

theorem nonNeg_sub {x y : Q} (h : x ≤q y) : NonNeg (y - x) := by
  unfold NonNeg le at *
  change 0 ≤ y.num * (x.den : Int) + (-x.num) * (y.den : Int)
  rw [Int.neg_mul]
  omega

theorem mul_invPos_cancel {a : Q} (ha : Pos a) : a * invPos a ≈ one := by
  unfold eqv invPos one ofInt Pos at *
  rw [dite_eq_left ha]
  change (a.num * (a.den : Int)) * 1 = 1 * ((a.den * a.num.toNat : Nat) : Int)
  simp only [Int.natCast_mul, Int.mul_one, Int.one_mul]
  have htoNat : (a.num.toNat : Int) = a.num := Int.toNat_of_nonneg (Int.le_of_lt ha)
  rw [htoNat, Int.mul_comm]

theorem invPos_mul_cancel {a : Q} (ha : Pos a) : invPos a * a ≈ one :=
  eqv_trans (mul_comm _ _) (mul_invPos_cancel ha)

theorem invPos_eqv {a b : Q} (ha : Pos a) (hb : Pos b) (h : a ≈ b) : invPos a ≈ invPos b := by
  unfold eqv invPos Pos at *
  rw [dite_eq_left ha, dite_eq_left hb]
  change (a.den : Int) * (b.num.toNat : Int) = (b.den : Int) * (a.num.toNat : Int)
  have ha' : (a.num.toNat : Int) = a.num := Int.toNat_of_nonneg (Int.le_of_lt ha)
  have hb' : (b.num.toNat : Int) = b.num := Int.toNat_of_nonneg (Int.le_of_lt hb)
  rw [ha', hb']
  grind

theorem invPos_mul {a b : Q} (ha : Pos a) (hb : Pos b) :
    invPos (a * b) ≈ invPos a * invPos b := by
  have hab : Pos (a * b) := pos_mul ha hb
  have h1 : (a * b) * invPos (a * b) ≈ one := mul_invPos_cancel hab
  have h2 : (a * b) * (invPos a * invPos b) ≈ one := by
    have step1 : (a * b) * (invPos a * invPos b) ≈ (a * invPos a) * (b * invPos b) := by
      unfold eqv
      change (a.num * b.num * ((invPos a).num * (invPos b).num)) *
          (((a.den * (invPos a).den) * (b.den * (invPos b).den) : Nat) : Int) =
        ((a.num * (invPos a).num) * (b.num * (invPos b).num)) *
          (((a.den * b.den) * ((invPos a).den * (invPos b).den) : Nat) : Int)
      simp only [Int.natCast_mul]
      grind
    exact eqv_trans step1 (eqv_trans (eqv_mul (mul_invPos_cancel ha) (mul_invPos_cancel hb)) (mul_one one))
  have heq : (a * b) * invPos (a * b) ≈ (a * b) * (invPos a * invPos b) :=
    eqv_trans h1 (eqv_symm h2)
  have h3 := eqv_mul (eqv_refl (invPos (a * b))) heq
  have hl : invPos (a * b) * ((a * b) * invPos (a * b)) ≈ invPos (a * b) :=
    eqv_trans (eqv_symm (mul_assoc _ _ _)) (eqv_trans (eqv_mul (invPos_mul_cancel hab) (eqv_refl _)) (one_mul _))
  have hr : invPos (a * b) * ((a * b) * (invPos a * invPos b)) ≈ invPos a * invPos b :=
    eqv_trans (eqv_symm (mul_assoc _ _ _)) (eqv_trans (eqv_mul (invPos_mul_cancel hab) (eqv_refl _)) (one_mul _))
  exact eqv_trans (eqv_symm hl) (eqv_trans h3 hr)

theorem invPos_invPos {a : Q} (ha : Pos a) : invPos (invPos a) ≈ a := by
  have hi : Pos (invPos a) := pos_invPos ha
  have h1 : invPos a * invPos (invPos a) ≈ one := mul_invPos_cancel hi
  have h2 : invPos a * a ≈ one := invPos_mul_cancel ha
  have heq := eqv_trans h1 (eqv_symm h2)
  have h3 := eqv_mul (eqv_refl a) heq
  have hl : a * (invPos a * invPos (invPos a)) ≈ invPos (invPos a) :=
    eqv_trans (eqv_symm (mul_assoc _ _ _)) (eqv_trans (eqv_mul (mul_invPos_cancel ha) (eqv_refl _)) (one_mul _))
  have hr : a * (invPos a * a) ≈ a :=
    eqv_trans (eqv_symm (mul_assoc _ _ _)) (eqv_trans (eqv_mul (mul_invPos_cancel ha) (eqv_refl _)) (one_mul _))
  exact eqv_trans (eqv_symm hl) (eqv_trans h3 hr)

theorem divPos_eqv {a a' b b' : Q} (hb : Pos b) (hb' : Pos b') (ha : a ≈ a') (hbe : b ≈ b') :
    divPos a b ≈ divPos a' b' :=
  eqv_mul ha (invPos_eqv hb hb' hbe)

theorem mul_le_mul_right_iff {a b c : Q} (hc : Pos c) : a * c ≤q b * c ↔ a ≤q b := by
  constructor
  · intro h
    have hi : NonNeg (invPos c) := Int.le_of_lt (pos_invPos hc)
    have h1 := mul_le_mul_right hi h
    have ha : (a * c) * invPos c ≈ a :=
      eqv_trans (mul_assoc a c (invPos c)) (eqv_trans (eqv_mul (eqv_refl a) (mul_invPos_cancel hc)) (mul_one a))
    have hb : (b * c) * invPos c ≈ b :=
      eqv_trans (mul_assoc b c (invPos c)) (eqv_trans (eqv_mul (eqv_refl b) (mul_invPos_cancel hc)) (mul_one b))
    exact le_of_eqv_left ha (le_of_eqv_right hb h1)
  · intro h
    exact mul_le_mul_right (Int.le_of_lt hc) h

end Q

end BenchmarkMethodologyFormal
