# MVP architecture: moved

This document now lives in the product repository, **`ria-platform`**, as
`docs/architecture.md`, next to the code it describes. It moved there at
revision 2 (2 December 2026), which replaced AKS with **Azure Container Apps**
as the compute platform on the architect's recommendation.

`ria-platform` is not on GitHub yet, so the document cannot be linked from
here. Ask the product owner for access.

Other documents in this repository still cite it by section, for example
"`docs/architecture.md` section 4.3". Section numbers are unchanged in
revision 2, which added a section 4.4 ("Hosting on Azure Container Apps").
Where those documents mention AKS, `CronJob`, `Deployment`, Helm or workload
identity, read Container Apps, Container Apps jobs, container apps, Terraform
and managed identity respectively.

The revision 1 text (31 October 2026) is in this repository's history:
`git show c705a47:docs/architecture.md`.
