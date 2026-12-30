#include <algorithm>
#include <array>
#include <chrono>
#include <cstdint>
#include <map>
#include <vector>

namespace qr_book_v1 {
constexpr int priceCount = 4096;
constexpr int updateCount = 32768;
constexpr int trials = 3;

class Baseline {
    std::map<int, int> levels[2];
public:
    void update(int side, int price, int quantity) {
        if (quantity == 0) levels[side].erase(price);
        else levels[side][price] = quantity;
    }

    int quantityAt(int side, int price) const {
        const auto found = levels[side].find(price);
        return found == levels[side].end() ? 0 : found->second;
    }
};

long long baselineDepth(const std::vector<std::vector<int>>& updates, int side, int low, int high) {
    Baseline book;
    for (const auto& update : updates) book.update(update[0], update[1], update[2]);
    long long depth = 0;
    for (int price = low; price <= high; ++price) depth += book.quantityAt(side, price);
    return depth;
}

struct Update { int side, price, quantity; };

std::vector<Update> makeTape() {
    // The same seed and update distribution apply to both books and every trial.
    std::uint32_t state = 0x4d595df4u;
    auto next = [&] { state = state * 1664525u + 1013904223u; return state; };
    std::vector<Update> tape;
    tape.reserve(updateCount);
    for (int i = 0; i < updateCount; ++i) {
        const int side = static_cast<int>(next() >> 31);
        const int price = static_cast<int>((next() >> 16) % priceCount) + 1;
        const int size = static_cast<int>((next() >> 16) % 1000) + 1;
        tape.push_back({side, price, i % 5 == 0 ? 0 : size});
    }
    return tape;
}

template<class Book>
void apply(Book& book, Update event) {
    book.update(event.side, event.price, event.quantity);
}

template<class Book>
bool matchesBaseline(const std::vector<Update>& tape) {
    Baseline baseline;
    Book candidate;
    for (std::size_t i = 0; i < tape.size(); ++i) {
        const auto event = tape[i];
        apply(baseline, event);
        apply(candidate, event);
        if (candidate.quantityAt(event.side, event.price) != baseline.quantityAt(event.side, event.price)) return false;
        if ((i + 1) % 512 == 0 || i + 1 == tape.size()) {
            for (int side = 0; side < 2; ++side) {
                for (int price = 1; price <= priceCount; ++price) {
                    if (candidate.quantityAt(side, price) != baseline.quantityAt(side, price)) return false;
                }
            }
        }
    }
    return true;
}

template<class Book>
void timedUpdate(Book& book, Update event) {
    apply(book, event);
    // The native GCC profile must execute each write even though a later update can replace it.
    asm volatile("" : : "g"(&book) : "memory");
}

using Clock = std::chrono::steady_clock;

long long nanos(Clock::duration elapsed) {
    return std::chrono::duration_cast<std::chrono::nanoseconds>(elapsed).count();
}

template<class Book>
void warmUp(const std::vector<Update>& tape) {
    Book book;
    for (auto event : tape) timedUpdate(book, event);
}

struct Sample { long long rate, p99; };

template<class Book>
Sample sample(const std::vector<Update>& tape) {
    Book throughputBook;
    const auto start = Clock::now();
    for (auto event : tape) timedUpdate(throughputBook, event);
    const auto elapsed = std::max(1LL, nanos(Clock::now() - start));

    // Sample update latency on a fresh book so clock calls do not affect bulk throughput.
    Book latencyBook;
    std::vector<long long> timings(tape.size());
    for (std::size_t i = 0; i < tape.size(); ++i) {
        const auto before = Clock::now();
        timedUpdate(latencyBook, tape[i]);
        timings[i] = std::max(0LL, nanos(Clock::now() - before));
    }
    const auto percentile = timings.begin() + (timings.size() * 99 + 99) / 100 - 1;
    std::nth_element(timings.begin(), percentile, timings.end());
    return {1'000'000'000LL * static_cast<long long>(tape.size()) / elapsed, *percentile};
}

template<class Book>
void run(bool casesPassed) {
    if (!casesPassed) {
        std::cout << "QR_ORDER_BOOK_V1_SKIPPED\n";
        return;
    }
    const auto tape = makeTape();
    if (!matchesBaseline<Book>(tape)) {
        std::cout << "QR_ORDER_BOOK_V1_MISMATCH\n";
        return;
    }

    warmUp<Baseline>(tape);
    warmUp<Book>(tape);
    std::cout << "QR_ORDER_BOOK_V1_OK\n";
    for (int trial = 0; trial < trials; ++trial) {
        Sample baseline, candidate;
        if (trial % 2 == 0) {
            baseline = sample<Baseline>(tape);
            candidate = sample<Book>(tape);
        } else {
            candidate = sample<Book>(tape);
            baseline = sample<Baseline>(tape);
        }
        std::cout << baseline.rate << ' ' << baseline.p99 << ' ' << candidate.rate << ' ' << candidate.p99 << '\n';
    }
}
}
