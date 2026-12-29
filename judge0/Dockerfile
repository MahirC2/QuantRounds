# Judge0 CE ships GCC 9.2. Keep an independent native C++20 sysroot,
# including the matching linker and libc, away from Rails' older glibc.
FROM alpine:3.22@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f AS compiler
RUN apk add --no-cache g++ && g++ -dumpfullversion > /gcc-version

FROM judge0/judge0:1.13.1@sha256:6b5d6a66aa19a8e878a52ea3c6a560afc1086734d96e2885b561fd5c6018f082
USER root
COPY --from=compiler /usr/ /usr/local/qr/usr/
COPY --from=compiler /lib/ /usr/local/qr/lib/
COPY --from=compiler /gcc-version /api/gcc-version
COPY start.sh /api/qr-start
COPY health.rb /api/qr-health.rb
COPY verify.rb /api/qr-verify.rb
COPY language.rb /api/qr-language.rb
RUN set -eu; \
    ln -s /usr/local/qr/lib/ld-musl-x86_64.so.1 /lib/ld-musl-x86_64.so.1; \
    printf '%s\n' '/usr/local/qr/lib:/usr/local/qr/usr/lib' > /etc/ld-musl-x86_64.path; \
    : > /api/judge0.conf; \
    sed -i '/^export | sudo tee /d' /api/scripts/workers; \
    printf '%s\n' '#include <bit>' '#include <iostream>' \
      'int main(){std::cout << std::popcount(7u);}' > /tmp/test.cpp; \
    /usr/local/qr/usr/bin/g++ --sysroot=/usr/local/qr -B/usr/local/qr/usr/bin/ -static -std=c++20 -pthread /tmp/test.cpp -o /tmp/test; \
    test "$(/tmp/test)" = 3; rm /tmp/test /tmp/test.cpp

# CE 1.13.1 calls prune_dead_workers on a remote Resque worker from the
# server's PID namespace. It deregisters healthy workers it cannot see.
# Keep /workers read-only and ignore expired Redis heartbeats instead.
RUN set -eu; \
    controller=/api/app/controllers/health_controller.rb; \
    grep -Fq 'Resque.workers.first.try(:prune_dead_workers)' "$controller"; \
    grep -Fq 'Resque.workers.each do |worker|' "$controller"; \
    sed -i \
      -e 's/Resque\.workers\.first\.try(:prune_dead_workers)/expired = Resque::Worker.all_workers_with_expired_heartbeats.map { |w| w.id }/' \
      -e '/Resque\.workers\.each do |worker|/a\      next if expired.include?(worker.id)' \
      "$controller"; \
    ruby -c "$controller"
USER judge0
ENTRYPOINT ["/bin/bash", "/api/qr-start"]
CMD ["server"]
