package domain

import (
	"testing"
	"time"
)

func TestProduct_Blocked(t *testing.T) {
	cases := []struct {
		name    string
		product Product
		want    string
	}{
		{"over the counter", Product{DrugClass: "otc", IsSold: true}, ""},
		{"limited over the counter", Product{DrugClass: "limited_otc", IsSold: true}, ""},
		{"not a drug", Product{IsSold: true}, ""},
		{"prescription with the switch off", Product{DrugClass: "prescription", IsSold: true}, BlockedPrescription},
		{"narcotic", Product{DrugClass: "narcotic", IsSold: true}, BlockedPrescription},
		{"precursor", Product{DrugClass: "precursor", IsSold: true}, BlockedPrescription},
		{"switch on", Product{DrugClass: "otc", RequiresPrescription: true, IsSold: true}, BlockedPrescription},
		{"not sold", Product{DrugClass: "otc"}, BlockedNotSold},
	}
	for _, c := range cases {
		if got := c.product.Blocked(); got != c.want {
			t.Errorf("%s: blocked = %q, want %q", c.name, got, c.want)
		}
	}
}

func TestSaleNumber_UsesTheMonthInJakarta(t *testing.T) {
	// 18.00 UTC on 31 January is already 1 February in Jakarta.
	date := SaleDate(time.Date(2027, 1, 31, 18, 0, 0, 0, time.UTC))
	if got := SaleNumber(date, 7); got != "PJ/2027/02/00007" {
		t.Errorf("number = %s", got)
	}
}
