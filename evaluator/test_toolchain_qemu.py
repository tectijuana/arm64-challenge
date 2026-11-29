"""Compare both build profiles on the five existing contracts using trusted fixtures."""
from worker import FIXTURES, evaluate, fixture_job

DEMO_CASES = {
    "C01-P009": ((["7"], ["1"]), (["-9223372036854775808"], ["0"])),
    "C01-P038": ((["3"], ["762"]), (["0"], ["0"])),
    "C01-P066": ((["-2", "5", "-7"], ["5", "-2", "-7"]), (["0", "0", "0"], ["0", "0", "0"])),
    "C01-P060": ((["6"], ["720"]), (["20"], ["2432902008176640000"])),
    "C12-P001": (([["3", "4", "4"], "4"], ["1"]), ([[], "0"], ["-1"])),
}


def main():
    from diagnostic_qemu import TrustedQemu
    profiles = (TrustedQemu("binutils"), TrustedQemu("gcc"))
    for exercise, cases in DEMO_CASES.items():
        tests = {group: [{"inputs": values, "expected": expected}]
                 for group, (values, expected) in zip(("functional", "edge"), cases)}
        job = fixture_job(FIXTURES / "demo" / (exercise + ".s"), exercise, tests=tests)
        results = [evaluate(profile, job) for profile in profiles]
        assert results[0] == results[1] and results[0]["outcomes"] == ["pass", "pass"], (exercise, results)
        print(exercise, "Binutils/GCC: 2/2")
    for name, status in (("06-programa.s", "pass"), ("11-programa-local.s", "pass"),
                         ("17-paridad-generada-gcc.s", "pass"), ("16-libc-no-permitida.s", "link_error")):
        job = fixture_job(FIXTURES / name)
        results = [evaluate(profile, job) for profile in profiles]
        assert results[0] == results[1], (name, results)
        assert results[0].get("buildError", results[0].get("outcomes")) == (
            "link_error" if status == "link_error" else ["pass"] * 4
        ), (name, results)
        print(name, status)


if __name__ == "__main__":
    main()
