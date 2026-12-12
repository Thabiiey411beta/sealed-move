using System;

/// <summary>K/M/B/T/Qa/Qi formatting; mirrors fmt() in the web engine.</summary>
public static class BigNumberFormatter
{
    static readonly string[] Units = { "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc" };

    public static string Format(double n)
    {
        if (double.IsInfinity(n)) return "∞";
        string sign = n < 0 ? "-" : "";
        double abs = Math.Abs(n);
        if (abs < 1000) return sign + (abs % 1 == 0 ? abs.ToString("0") : abs.ToString(abs < 10 ? "0.0" : "0"));
        int tier = (int)Math.Floor(Math.Log10(abs) / 3);
        tier = Math.Min(tier, Units.Length);
        double scaled = abs / Math.Pow(1000, tier);
        string digits = scaled >= 100 ? "0" : scaled >= 10 ? "0.0" : "0.00";
        return $"{sign}{scaled.ToString(digits)}{Units[tier - 1]}";
    }
}
