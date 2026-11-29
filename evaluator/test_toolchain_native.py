"""Compare all five pilot contracts on both local AArch64 images through Docker/runsc."""
import argparse
import os

from test_toolchain_qemu import DEMO_CASES
from worker import FIXTURES, Sandbox, evaluate, fixture_job, self_test


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--binutils-image", required=True)
    parser.add_argument("--gcc-image", required=True)
    args = parser.parse_args()
    socket = os.getenv("ARM64_DOCKER_SOCKET", "/var/run/docker.sock")
    pids_limit = int(os.getenv("ARM64_PIDS_LIMIT", "256"))
    for profile, image in (("binutils", args.binutils_image), ("gcc", args.gcc_image)):
        sandbox = Sandbox(image, socket, profile, pids_limit)
        versions = self_test(sandbox)
        for exercise, cases in DEMO_CASES.items():
            tests = {group: [{"inputs": values, "expected": expected}]
                     for group, (values, expected) in zip(("functional", "edge"), cases)}
            job = fixture_job(FIXTURES / "demo" / (exercise + ".s"), exercise, tests=tests)
            result = evaluate(sandbox, job)
            if result.get("outcomes") != ["pass", "pass"]:
                raise RuntimeError(f"{profile} {exercise}: {result}")
            print(f"{profile} {exercise}: 2/2 en AArch64 con runsc", flush=True)
        print(versions)


if __name__ == "__main__":
    main()
