document
  .getElementById("generateExamBtn")
  ?.addEventListener("click", () => {

    const grade =
      document.getElementById("cbcGrade").value;

    const area =
      document.getElementById("learningArea").value;

    const difficulty =
      document.getElementById("difficulty").value;

    document.getElementById(
      "examOutput"
    ).innerHTML = `

      <h3>
        AI Examination Generated Successfully
      </h3>

      <p>
        Grade:
        <strong>${grade}</strong>
      </p>

      <p>
        Learning Area:
        <strong>${area}</strong>
      </p>

      <p>
        Difficulty:
        <strong>${difficulty}</strong>
      </p>

      <hr/>

      <h4>SECTION A</h4>

      <ol>
        <li>
          Which one of the following
          is a physical feature?
        </li>

        <li>
          State two causes of
          soil erosion.
        </li>
      </ol>

    `;
  });