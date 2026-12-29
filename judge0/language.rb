# Only the private QuantRounds Judge0 database uses this language ID.
gcc = File.read("/api/gcc-version").strip
language = Language.unscoped.find_or_initialize_by(id: 1054)
language.update!(
  name: "C++ (GCC #{gcc}, native C++20)",
  is_archived: false,
  source_file: "main.cpp",
  compile_cmd: "/usr/local/qr/usr/bin/g++ --sysroot=/usr/local/qr -B/usr/local/qr/usr/bin/ -static -O2 -pthread %s main.cpp",
  run_cmd: "./a.out"
)

# /workers only lists queues that Redis has seen. Register the empty queue
# at startup so readiness does not depend on the first real submission.
Resque.redis.sadd(:queues, ENV.fetch("JUDGE0_VERSION"))
