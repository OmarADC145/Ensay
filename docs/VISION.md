# Rehearse reality

Developers should be able to ask what a change did and receive an experiment they can repeat. A test is more useful when the developer can see the exact inputs, the behavior that contradicted an expectation and the evidence that would change the verdict.

ENSAY connects three things.

1. A **scenario** states the intended behavior and supplies controlled inputs.
2. A **run** records what the machine observed, with a bounded scope and cost.
3. A **comparison** asks whether the two experiments exercised the same behavior.

The first case is deliberately narrow. A checkout request is rejected by a real handler. Another developer can review the request status, replay the scenario and verify the repaired checkout. The stricter comparison protects against a superficially green result caused by omitting the final step.

Future work should improve the variety of reproducible experiments, the quality of evidence and the ability to challenge a diagnosis. Human and machine-generated changes deserve the same standard. The product must remain maintainable on a local computer, with an open format and a useful model-free path.

See [the research](RESEARCH.md), [experiments](INNOVATION.md) and [current limits](FEATURES.md).
